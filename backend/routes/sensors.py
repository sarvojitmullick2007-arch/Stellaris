"""ESP32 + TSL2591 ambient light sensor telemetry routes."""

from datetime import datetime
import math
import random
from typing import Optional
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.schemas import SensorHeartbeatIn, SensorReadingIn, SensorReadingOut
from backend.services.sensor_service import (
    get_dashboard_sensor_state,
    HEARTBEATS, create_simulated_tsl2591_sample,
    get_latest_sensor_state,
    get_sensor_history,
    hardware_connection,
    ingest_hardware_heartbeat,
    ingest_sensor_reading,
)
from backend.utils.validators import ensure_utc
from backend.utils.ws_manager import ws_manager

router = APIRouter(prefix="/api/sensors", tags=["Sensors"])


@router.post("/heartbeat", status_code=204)
def receive_hardware_heartbeat(payload: SensorHeartbeatIn, db: Session = Depends(get_db)):
    """Verify ESP32 communication without treating its digital input as a light reading."""
    ingest_hardware_heartbeat(db, payload)
    return None


@router.post("/readings", response_model=SensorReadingOut, status_code=201)
async def submit_sensor_reading(payload: SensorReadingIn, db: Session = Depends(get_db)):
    """Receive an ambient light reading from an ESP32 + TSL2591 node."""
    reading = ingest_sensor_reading(db, payload)
    out = SensorReadingOut(
        id=reading.id,
        device_id=reading.device_id,
        lux=reading.lux,
        ir_raw=reading.ir_raw,
        full_spectrum_raw=reading.full_spectrum_raw,
        visible_raw=reading.visible_raw,
        gain=reading.gain,
        integration_time_ms=reading.integration_time_ms,
        sensor_status=reading.sensor_status,
        location=reading.location,
        is_simulated=reading.is_simulated,
        source_tag=reading.source_tag,
        recorded_at=ensure_utc(reading.recorded_at),
    )
    await ws_manager.broadcast_json({"event": "sensor_reading", "data": out.model_dump(mode="json")})
    return out


@router.get("/latest")
def read_latest_sensor(
    device_id: Optional[str] = None,
    include_simulated: bool = False,
    db: Session = Depends(get_db),
):
    """Get latest ambient light reading and true hardware connection state."""
    connected, _ = hardware_connection(db, device_id)
    if connected:
        return get_dashboard_sensor_state(db, device_id=device_id)
    return get_latest_sensor_state(db, device_id=device_id, include_simulated=include_simulated)


@router.get("/history")
def read_sensor_history(
    device_id: Optional[str] = None,
    hours: int = Query(default=24, ge=0, le=720),
    limit: int = Query(default=300, ge=1, le=2000),
    include_simulated: bool = False,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    db: Session = Depends(get_db),
):
    """Retrieve historical ambient light readings stored in SQLite."""
    connected, hardware_id = hardware_connection(db, device_id)
    rows = get_sensor_history(
        db,
        device_id=device_id,
        hours=hours,
        limit=limit,
        include_simulated=include_simulated,
        simulated_only=False,
        start_time=ensure_utc(start_time),
        end_time=ensure_utc(end_time),
    )
    return {
        "count": len(rows),
        "include_simulated": include_simulated,
        "readings": [
            {
                "id": r.id,
                "device_id": r.device_id,
                "lux": r.lux,
                "ir_raw": r.ir_raw,
                "full_spectrum_raw": r.full_spectrum_raw,
                "visible_raw": r.visible_raw,
                "gain": r.gain,
                "integration_time_ms": r.integration_time_ms,
                "sensor_status": r.sensor_status,
                "location": r.location,
                "is_simulated": r.is_simulated,
                "source_tag": r.source_tag,
                "recorded_at": ensure_utc(r.recorded_at).isoformat(),
            }
            for r in rows
        ],
    }


@router.post("/demo/sample", response_model=SensorReadingOut)
async def generate_simulated_sample(
    device_id: str = "DEMO-TSL2591",
    db: Session = Depends(get_db),
):
    """Generate a single explicitly-labelled simulated demo reading for UI testing."""
    phase = (datetime.now().second / 60.0) * 2.0 * math.pi
    lux_val = round(max(0.05, 0.45 + 0.25 * math.sin(phase) + random.uniform(-0.08, 0.08)), 3)
    payload = SensorReadingIn(
        device_id=device_id,
        lux=lux_val,
        ir_raw=14,
        full_spectrum_raw=48,
        visible_raw=34,
        gain="HIGH",
        integration_time_ms=400,
        sensor_status="demo",
        location="Simulated Test Bench",
        is_simulated=True,
    )
    reading = ingest_sensor_reading(db, payload)
    out = SensorReadingOut(
        id=reading.id,
        device_id=reading.device_id,
        lux=reading.lux,
        ir_raw=reading.ir_raw,
        full_spectrum_raw=reading.full_spectrum_raw,
        visible_raw=reading.visible_raw,
        gain=reading.gain,
        integration_time_ms=reading.integration_time_ms,
        sensor_status=reading.sensor_status,
        location=reading.location,
        is_simulated=True,
        source_tag=reading.source_tag,
        recorded_at=ensure_utc(reading.recorded_at),
    )
    await ws_manager.broadcast_json({"event": "sensor_reading", "data": out.model_dump(mode="json")})
    return out


@router.post("/simulation/sample")
def temporary_sample(device_id: Optional[str] = None, db: Session = Depends(get_db)):
    from datetime import timezone
    from backend.config import get_settings
    now = datetime.now(timezone.utc)
    candidates = [(key, value) for key, value in HEARTBEATS.items()
                  if (not device_id or key == device_id)
                  and (now - value[0]).total_seconds() <= get_settings().stellaris_sensor_offline_seconds]
    if not candidates:
        raise HTTPException(409, "ESP32 heartbeat is stale or unavailable. Simulation stopped.")
    identifier, (at, signal) = max(candidates, key=lambda item: item[1][0])
    real = get_latest_sensor_state(db, identifier)
    if real.get("reading") and real.get("age_seconds", 999999) <= get_settings().stellaris_sensor_offline_seconds:
        raise HTTPException(409, "Genuine TSL2591 readings are available. Simulation stopped.")
    return {"reading": create_simulated_tsl2591_sample(db, identifier, persist=False),
            "signal_high": signal, "heartbeat_at": at.isoformat(),
            "expires_at": (at + __import__('datetime').timedelta(seconds=get_settings().stellaris_sensor_offline_seconds)).isoformat()}
