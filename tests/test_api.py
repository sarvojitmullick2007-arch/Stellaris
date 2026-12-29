"""Comprehensive integration and scientific-integrity test suite for STELLARIS."""

import io
import os
import tempfile
import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

# Point SQLite to an isolated temp file before importing backend app
_TMP_DB = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_TMP_DB.close()
os.environ["STELLARIS_DATABASE_URL"] = f"sqlite:///{_TMP_DB.name}"

from backend.main import app  # noqa: E402
from backend.database import engine, init_db  # noqa: E402


@pytest.fixture(scope="module")
def client():
    init_db()
    with TestClient(app) as c:
        yield c
    engine.dispose()
    if os.path.exists(_TMP_DB.name):
        os.remove(_TMP_DB.name)


def _make_synthetic_sky_png() -> bytes:
    """Create a synthetic dark night-sky image with bright dots and a diffuse cloud patch."""
    img = np.full((320, 480, 3), (12, 10, 8), dtype=np.uint8)
    # Diffuse cloud-like patch on right half
    cv2.ellipse(img, (340, 150), (95, 55), 0, 0, 360, (110, 115, 120), -1)
    img = cv2.GaussianBlur(img, (21, 21), 0)
    # Sharp star-like points on left half
    for pt in [(60, 70), (110, 120), (145, 55), (95, 220), (180, 180)]:
        cv2.circle(img, pt, 2, (250, 248, 245), -1)
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def test_health_and_initial_honest_states(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    # Before any ESP32 packet arrives, sensor must report awaiting_data (never fabricated)
    s = client.get("/api/sensors/latest")
    assert s.status_code == 200
    body = s.json()
    assert body["available"] is False
    assert body["connection_status"] == "awaiting_data"


def test_settings_update_and_validation(client):
    r = client.get("/api/settings")
    assert r.status_code == 200
    assert "latitude" in r.json()

    upd = client.put(
        "/api/settings",
        json={"location_name": "Hanle Observatory", "latitude": 32.7794, "longitude": 78.9642, "elevation_m": 4500},
    )
    assert upd.status_code == 200
    assert upd.json()["location_name"] == "Hanle Observatory"

    bad = client.put("/api/settings", json={"latitude": 120.0})
    assert bad.status_code == 422


def test_device_management_and_sensor_ingestion(client):
    # Register device
    d = client.post(
        "/api/devices",
        json={"device_id": "ESP32-TEST-01", "name": "Test Roof Node", "sensor_type": "TSL2591"},
    )
    assert d.status_code == 201
    assert d.json()["connection_status"] == "awaiting_data"

    # Submit simulated reading: must NOT mark real hardware as connected
    sim = client.post("/api/sensors/demo/sample?device_id=DEMO-TSL2591")
    assert sim.status_code == 200
    assert sim.json()["is_simulated"] is True

    real_latest = client.get("/api/sensors/latest?include_simulated=false")
    assert real_latest.json()["available"] is False

    # Submit real ESP32 reading
    post = client.post(
        "/api/sensors/readings",
        json={
            "device_id": "ESP32-TEST-01",
            "lux": 0.315,
            "ir_raw": 11,
            "full_spectrum_raw": 42,
            "visible_raw": 31,
            "gain": "HIGH",
            "integration_time_ms": 400,
            "sensor_status": "ok",
            "is_simulated": False,
        },
    )
    assert post.status_code == 201
    assert post.json()["lux"] == 0.315

    # Now real latest & device status reflect actual telemetry
    latest = client.get("/api/sensors/latest")
    assert latest.status_code == 200
    assert latest.json()["available"] is True
    assert latest.json()["connection_status"] == "connected"
    assert latest.json()["reading"]["lux"] == 0.315

    dev = client.get("/api/devices/ESP32-TEST-01")
    assert dev.status_code == 200
    assert dev.json()["connection_status"] == "connected"

    # Reject negative lux
    invalid = client.post("/api/sensors/readings", json={"device_id": "ESP32-TEST-01", "lux": -2.0})
    assert invalid.status_code == 422


def test_air_quality_manual_and_history(client):
    r = client.post(
        "/api/air-quality/manual",
        json={
            "location": "Hanle",
            "station_name": "Manual CPCB Log",
            "aqi": 42,
            "pm25": 14.5,
            "pm10": 28.0,
        },
    )
    assert r.status_code == 201
    body = r.json()
    assert body["aqi"] == 42.0
    assert body["aqi_category"] == "Good"
    assert body["data_mode"] == "manual"

    hist = client.get("/api/air-quality/history")
    assert hist.status_code == 200
    assert hist.json()["count"] >= 1


def test_sky_image_opencv_pipeline_and_error_handling(client):
    png_bytes = _make_synthetic_sky_png()
    res = client.post(
        "/api/sky/analyze",
        files={"file": ("test_sky.png", io.BytesIO(png_bytes), "image/png")},
        data={"location": "Hanle Observatory", "save_to_history": "true"},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["analysis_status"] == "completed"
    assert body["image_width"] == 480
    assert body["bright_point_candidates"] >= 3
    assert body["estimated_cloud_cover_pct"] is not None
    assert len(body["caveats"]) >= 1

    # Verify both original & processed files are served cleanly
    orig_img = client.get(body["original_url"])
    assert orig_img.status_code == 200
    proc_img = client.get(body["processed_url"])
    assert proc_img.status_code == 200
    assert proc_img.headers["content-type"].startswith("image/")

    # Clean up generated test artifacts from uploads/ and processed/
    from pathlib import Path
    from backend.config import PROCESSED_DIR, UPLOADS_DIR
    (UPLOADS_DIR / Path(body["original_url"]).name).unlink(missing_ok=True)
    (PROCESSED_DIR / Path(body["processed_url"]).name).unlink(missing_ok=True)

    # Corrupted image should be rejected with 400
    bad = client.post(
        "/api/sky/analyze",
        files={"file": ("corrupt.jpg", io.BytesIO(b"not-a-real-jpeg-file-payload-bytes" * 4), "image/jpeg")},
    )
    assert bad.status_code == 400

    # Unsupported extension rejected with 400
    bad_ext = client.post(
        "/api/sky/analyze",
        files={"file": ("notes.txt", io.BytesIO(b"hello world" * 10), "text/plain")},
    )
    assert bad_ext.status_code == 400


def test_skyfield_astronomy_and_observation_planner(client):
    astro = client.get("/api/astronomy/conditions?target_object=Saturn&save_record=true")
    assert astro.status_code == 200
    abody = astro.json()
    assert abody["selected_object"]["name"] == "Saturn"
    assert len(abody["all_objects"]) == 9
    assert len(abody["altitude_timeline"]) == 25
    assert 0.0 <= abody["moon_illumination_pct"] <= 100.0

    bad_obj = client.get("/api/astronomy/conditions?target_object=PlutoFake")
    assert bad_obj.status_code == 400

    plan = client.post("/api/observations/plan", json={"target_object": "Jupiter", "save_summary": True})
    assert plan.status_code == 200
    pbody = plan.json()
    assert pbody["is_indicative_estimate"] is True
    assert len(pbody["factors"]) >= 4
    assert pbody["metrics"]["ambient_lux"] == 0.315


def test_history_and_reports_csv_pdf(client):
    overview = client.get("/api/overview")
    assert overview.status_code == 200
    assert overview.json()["ambient_light"]["available"] is True

    hist = client.get("/api/history/all?data_type=sensors")
    assert hist.status_code == 200
    assert hist.json()["count"] >= 1

    csv_resp = client.get("/api/history/export/csv?data_type=sensors")
    assert csv_resp.status_code == 200
    assert "ESP32-TEST-01" in csv_resp.text

    rep_csv = client.get("/api/reports/export/csv")
    assert rep_csv.status_code == 200
    assert "STELLARIS OBSERVATION REPORT" in rep_csv.text

    rep_pdf = client.get("/api/reports/export/pdf")
    assert rep_pdf.status_code == 200
    assert rep_pdf.content.startswith(b"%PDF-")

    # Cleanup test device
    del_resp = client.delete("/api/devices/ESP32-TEST-01")
    assert del_resp.status_code == 204


def test_email_otp_auth_flow(client):
    # Unauthenticated /me returns 401
    unauth = client.get("/api/auth/me")
    assert unauth.status_code == 401

    # Invalid email rejected
    bad_email = client.post("/api/auth/request-otp", json={"email": "not-an-email"})
    assert bad_email.status_code == 422

    # Valid email generates local preview OTP when SMTP/Supabase are unset
    req = client.post("/api/auth/request-otp", json={"email": "Observer@Stellaris.Test"})
    assert req.status_code == 200
    body = req.json()
    assert body["delivery_mode"] == "local_preview"
    assert body["email"] == "observer@stellaris.test"
    code = body["preview_code"]
    assert len(code) == 6 and code.isdigit()

    # Immediate resend hits cooldown
    resend = client.post("/api/auth/request-otp", json={"email": "observer@stellaris.test"})
    assert resend.status_code == 429

    # Incorrect code rejected
    wrong = client.post("/api/auth/verify-otp", json={"email": "observer@stellaris.test", "code": "000000" if code != "000000" else "111111"})
    assert wrong.status_code == 400

    # Correct code authenticates and creates session
    ok = client.post("/api/auth/verify-otp", json={"email": "observer@stellaris.test", "code": code})
    assert ok.status_code == 200
    token = ok.json()["token"]
    assert ok.json()["user"]["email"] == "observer@stellaris.test"

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["authenticated"] is True

    # Logout revokes session
    out = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token}"})
    assert out.status_code == 200

    after = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert after.status_code == 401
