"""End-to-end checks with disposable SQLite and image storage."""
from datetime import datetime, timedelta, timezone

from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend import database, main
from backend.models import SkyImageAnalysis
from backend.routes import sky_analysis
from backend.services import image_analysis_service, air_quality_service


@pytest.fixture
def isolated(tmp_path, monkeypatch):
    engine = create_engine("sqlite:///" + (tmp_path / "audit.db").as_posix())
    sessions = sessionmaker(bind=engine)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "SessionLocal", sessions)
    for key in ("UPLOADS_DIR", "PROCESSED_DIR"):
        path = tmp_path / key
        path.mkdir()
        for module in (sky_analysis, image_analysis_service):
            monkeypatch.setattr(module, key, path)
    with TestClient(main.app) as client:
        yield client, sessions
    engine.dispose()


def upload(client, ext="png"):
    pixels = np.full((240, 360, 3), 245, dtype=np.uint8)
    pixels[60:180, 30:160] = 10
    payload = cv2.imencode("." + ext, pixels)[1].tobytes()
    res = client.post("/api/sky/analyze", files={"file": ("sample." + ext, payload)})
    assert res.status_code == 201, res.text
    return res.json()


def test_site_time_plan_and_empty_report(isolated):
    client, _ = isolated
    site = dict(latitude=22.57, longitude=88.36, location="Kolkata", timezone="Asia/Kolkata",
                observation_time="2026-12-30T21:30")
    for target in ("Moon", "Jupiter"):
        query = dict(site, target_object=target)
        astro = client.get("/api/astronomy/conditions", params=query).json()
        assert astro["observation_time_utc"] == "2026-12-30T16:00:00+00:00"
        assert astro["selected_object"]["name"] == target
        assert astro["altitude_timeline"][0]["timestamp"].startswith("2026-12-30T00:00")
        plan = client.post("/api/observations/plan", json=dict(query, save_summary=True)).json()
        assert plan["metrics"]["ambient_lux"] is None
        assert plan["metrics"]["target_altitude_deg"] == astro["selected_object"]["altitude_deg"]
        assert plan["indicative_index"] is None
    assert client.get("/api/observations/history").json()["count"] == 2
    for bad in [dict(latitude=12), dict(observation_time="bad"), dict(timezone="Bad/Zone"),
                dict(timezone="America/New_York", observation_time="2026-03-08T02:30")]:
        assert client.post("/api/observations/plan", json=bad).status_code in (400, 422)
    assert client.put("/api/settings", json={"timezone": "Invalid/Zone"}).status_code == 422
    for fmt in ["preview", "export/csv", "export/pdf"]:
        url = "/api/reports/" + fmt
        assert client.get(url, params={"start_time": "2026-12-31", "end_time": "2026-12-30"}).status_code == 400
        r = client.get(url, params={"include_astronomy": False, "include_air_quality": False,
                                    "include_sky_images": False, "start_time": "2026-12-31T00:00"})
        assert r.status_code == 200
        if fmt == "preview":
            assert not any(r.json()["summary_counts"].values())
            assert r.json()["astronomy"] is None
        elif fmt.endswith("csv"):
            assert "AMBIENT LIGHT" in r.text and "AIR QUALITY RECORDS" not in r.text
            assert "SKY IMAGE" not in r.text and "ASTRONOMICAL CONDITIONS" not in r.text
        else:
            assert r.content.startswith(b"%PDF-")


@pytest.mark.parametrize("ext", ["jpg", "png", "webp"])
def test_unsuitable_frame_and_removal(isolated, ext):
    client, _ = isolated
    row = upload(client, ext)
    assert row["analysis_status"] == "uncertain"
    assert row["estimated_cloud_cover_pct"] is None
    url = "/api/sky/" + str(row["id"])
    assert client.get(row["original_url"]).status_code == 200
    assert client.delete(url).json()["cleanup_pending"] is False
    assert client.delete(url).status_code == 404
    assert client.get("/api/sky/history").json()["total"] == 0
    for key in ["original_url", "processed_url"]:
        assert client.get(row[key]).status_code == 404


def test_shared_file_and_unsafe_storage(isolated, tmp_path):
    client, sessions = isolated
    first, second = upload(client), upload(client)
    with sessions() as db:
        one = db.get(SkyImageAnalysis, first["id"])
        two = db.get(SkyImageAnalysis, second["id"])
        two.original_path = one.original_path
        db.commit()
    assert client.delete("/api/sky/" + str(first["id"])).status_code == 200
    assert client.get(first["original_url"]).status_code == 200
    assert client.get(first["processed_url"]).status_code == 404
    outside = tmp_path / "proc_123456789abc.jpg"
    outside.write_bytes(b"keep")
    with sessions() as db:
        db.get(SkyImageAnalysis, second["id"]).processed_path = str(outside)
        db.commit()
    assert client.delete("/api/sky/" + str(second["id"])).status_code == 409
    assert client.get(first["original_url"]).status_code == 200
    assert client.get("/api/sky/history").json()["total"] == 1
    assert outside.read_bytes() == b"keep"


def test_late_and_invalid_packets(isolated):
    client, _ = isolated
    url = "/api/sensors/readings"
    packet = dict(device_id="TEST-ONLY", lux=1.2, sensor_status="ok")
    now = datetime.now(timezone.utc)
    old = (now - timedelta(hours=1)).isoformat()
    for bad in [dict(sensor_status="demo"), dict(sensor_status="other"),
                dict(timestamp=(now + timedelta(days=1)).isoformat())]:
        assert client.post(url, json={**packet, **bad}).status_code == 422
    for stamp, status in [(old, "disconnected"), (now.isoformat(), "connected"), (old, "connected")]:
        assert client.post(url, json=dict(packet, timestamp=stamp)).status_code == 201
        assert client.get("/api/sensors/latest").json()["connection_status"] == status
        assert client.get("/api/devices/TEST-ONLY").json()["connection_status"] == status
    assert client.get("/api/sensors/history").json()["count"] == 3


def test_aqi_outage_does_not_borrow_another_city(isolated, monkeypatch):
    client, _ = isolated
    async def offline(*args, **kwargs):
        return None

    for provider in [air_quality_service.CPCBDataGovProvider, air_quality_service.OpenMeteoAirQualityProvider]:
        monkeypatch.setattr(provider, "fetch", offline)
    assert client.post("/api/air-quality/manual", json={"location": "Delhi", "aqi": 40}).status_code == 201
    assert client.get("/api/air-quality/current?city=Kolkata").json()["data_mode"] == "unavailable"
    assert client.get("/api/air-quality/current?city=Delhi").json()["data_mode"] == "manual"


def test_image_removal_failure_and_missing_file(isolated, monkeypatch):
    client, sessions = isolated
    row = upload(client)
    url = "/api/sky/" + str(row["id"])
    assert client.delete(url, params={"analyzed_at": "2000-01-01T00:00Z"}).status_code == 409
    rename = Path.rename

    def locked_overlay(path, target):
        if path.name.startswith("proc_"):
            raise PermissionError("locked")
        return rename(path, target)

    with monkeypatch.context() as patch:
        patch.setattr(Path, "rename", locked_overlay)
        assert client.delete(url).status_code == 500
    assert client.get(row["original_url"]).status_code == 200
    assert client.get(row["processed_url"]).status_code == 200
    with sessions() as db:
        Path(db.get(SkyImageAnalysis, row["id"]).processed_path).unlink()
    assert client.delete(url, params={"analyzed_at": row["analyzed_at"]}).status_code == 200
    assert client.get(row["original_url"]).status_code == 404


def test_site_time_report_boundaries(isolated):
    client, _ = isolated
    assert client.put("/api/settings", json={"timezone": "Asia/Kolkata"}).status_code == 200
    for hour in (15, 16, 17):
        packet = {"device_id": "TEST-REPORT", "lux": hour, "timestamp": f"2024-05-10T{hour}:00:00Z"}
        assert client.post("/api/sensors/readings", json=packet).status_code == 201
    params = dict(start_time="2024-05-10T21:00", end_time="2024-05-10T22:00",
                  include_astronomy=False, include_sky_images=False)
    data = client.get("/api/reports/preview", params=params).json()
    assert [r["lux"] for r in data["sensor_readings"]] == [16]
    csv = client.get("/api/reports/export/csv", params=params).text
    assert "TEST-REPORT,16.0" in csv and csv.count("TEST-REPORT") == 1
    assert "SKY IMAGE" not in csv
    assert client.get("/api/reports/export/pdf", params=params).content.startswith(b"%PDF-")
