"""Additional verification, security, and integration tests for STELLARIS."""

import asyncio
import io
import logging
import os
import tempfile
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from fastapi.testclient import TestClient

_TMP_DB = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_TMP_DB.close()
os.environ.setdefault("STELLARIS_DATABASE_URL", f"sqlite:///{_TMP_DB.name}")

from backend.config import get_settings  # noqa: E402
from backend.database import engine, init_db  # noqa: E402
from backend.main import app  # noqa: E402
from backend.services.air_quality_service import CPCBDataGovProvider  # noqa: E402


@pytest.fixture(scope="module")
def client():
    init_db()
    with TestClient(app) as c:
        yield c
    engine.dispose()
    if os.path.exists(_TMP_DB.name):
        os.remove(_TMP_DB.name)


def test_device_lifecycle_and_validation(client):
    r1 = client.post("/api/devices", json={"device_id": "ESP32-SEC-01", "name": "Roof Node"})
    assert r1.status_code == 201

    dup = client.post("/api/devices", json={"device_id": "ESP32-SEC-01", "name": "Duplicate"})
    assert dup.status_code == 409

    upd = client.patch("/api/devices/ESP32-SEC-01", json={"name": "North Roof Node"})
    assert upd.status_code == 200
    assert upd.json()["name"] == "North Roof Node"

    logs = client.get("/api/devices/ESP32-SEC-01/logs")
    assert logs.status_code == 200
    assert logs.json()["device_id"] == "ESP32-SEC-01"

    missing = client.get("/api/devices/NONEXISTENT-99")
    assert missing.status_code == 404

    deleted = client.delete("/api/devices/ESP32-SEC-01")
    assert deleted.status_code == 204


def test_websocket_broadcast_on_sensor_ingestion(client):
    with client.websocket_connect("/ws/live") as ws:
        res = client.post(
            "/api/sensors/readings",
            json={
                "device_id": "ESP32-WS-01",
                "lux": 0.25,
                "sensor_status": "ok",
                "is_simulated": False,
            },
        )
        assert res.status_code == 201
        msg = ws.receive_json()
        assert msg["event"] == "sensor_reading"
        assert msg["data"]["device_id"] == "ESP32-WS-01"
        assert msg["data"]["lux"] == 0.25

    client.delete("/api/devices/ESP32-WS-01")


def test_sky_upload_security_and_limits(client):
    # Path traversal attempt should not expose backend files
    trav = client.get("/api/sky/files/original/..%2F..%2Fconfig.py")
    assert trav.status_code in (400, 404)

    bad_cat = client.get("/api/sky/files/secrets/config.py")
    assert bad_cat.status_code == 400

    # Empty file rejected
    empty = client.post(
        "/api/sky/analyze",
        files={"file": ("empty.png", io.BytesIO(b""), "image/png")},
    )
    assert empty.status_code == 400

    # Oversized (>15 MB) rejected with 413
    oversized = client.post(
        "/api/sky/analyze",
        files={"file": ("huge.png", io.BytesIO(b"\x00" * (15 * 1024 * 1024 + 1)), "image/png")},
    )
    assert oversized.status_code == 413


def test_astronomy_all_objects_and_validation(client):
    objs = client.get("/api/astronomy/objects")
    assert objs.status_code == 200
    names = objs.json()["objects"]
    assert set(names) == {
        "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"
    }

    # Invalid coordinates rejected
    bad_lat = client.get("/api/astronomy/conditions?latitude=95")
    assert bad_lat.status_code == 422

    # Invalid timezone gracefully falls back without 500
    tz_fallback = client.get("/api/astronomy/conditions?timezone=Invalid/Timezone&target_object=Moon")
    assert tz_fallback.status_code == 200
    assert tz_fallback.json()["selected_object"]["name"] == "Moon"


def test_history_all_types_and_date_filtering(client):
    now = datetime.now(timezone.utc)
    future_start = (now + timedelta(days=1)).isoformat()

    for dtype in ("sensors", "air_quality", "sky_images", "astronomy", "observations", "device_logs"):
        res = client.get(f"/api/history/all?data_type={dtype}")
        assert res.status_code == 200
        assert res.json()["data_type"] == dtype

        # Future date filter returns 0 records
        empty = client.get("/api/history/all", params={"data_type": dtype, "start_time": future_start})
        assert empty.status_code == 200
        assert empty.json()["count"] == 0


def test_cpcb_api_key_not_leaked_in_logs(monkeypatch, caplog):
    secret = "TEST_SECRET_CPCB_KEY_999"
    cfg = get_settings()
    monkeypatch.setattr(cfg, "cpcb_api_key", secret)

    class FailingClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, params=None):
            req = httpx.Request("GET", url, params=params)
            raise httpx.ConnectError(f"Failed connecting to {req.url}", request=req)

    monkeypatch.setattr(httpx, "AsyncClient", FailingClient)

    provider = CPCBDataGovProvider()
    with caplog.at_level(logging.WARNING):
        res = asyncio.run(provider.fetch("Bengaluru", 12.9716, 77.5946))

    assert res is None
    assert secret not in caplog.text
