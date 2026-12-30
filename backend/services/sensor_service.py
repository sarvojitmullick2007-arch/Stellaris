"""Sensor ingestion, query, and connection state service for ESP32 + TSL2591."""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from backend.config import get_settings
from backend.models import Device, DeviceStatusLog, SensorReading
from backend.schemas import SensorReadingIn
from backend.utils.validators import ensure_utc


def ingest_sensor_reading(db: Session, payload: SensorReadingIn) -> SensorReading:
    """Persist a validated TSL2591 reading and update device heartbeat if real."""
    recorded_at = ensure_utc(payload.timestamp) or datetime.now(timezone.utc)

    device = db.query(Device).filter(Device.device_id == payload.device_id).first()
    if not device:
        device = Device(
            device_id=payload.device_id,
            name=f"Auto-registered {payload.device_id}",
            sensor_type="TSL2591",
            location=payload.location,
            notes="Auto-created upon receiving telemetry",
            is_active=True,
        )
        db.add(device)
        db.flush()

    if not payload.is_simulated and (not device.last_seen_at or recorded_at > ensure_utc(device.last_seen_at)):
        was_offline = (
            device.last_seen_at is None
            or (recorded_at - ensure_utc(device.last_seen_at)).total_seconds()
            > get_settings().stellaris_sensor_offline_seconds
        )
        device.last_seen_at = recorded_at
        if payload.location and not device.location:
            device.location = payload.location
        if was_offline:
            db.add(
                DeviceStatusLog(
                    device_id=device.device_id,
                    status="connected",
                    details=f"Telemetry received ({payload.lux:.3f} lux)",
                    recorded_at=recorded_at,
                )
            )

    reading = SensorReading(
        device_id=payload.device_id,
        lux=round(float(payload.lux), 4),
        ir_raw=payload.ir_raw,
        full_spectrum_raw=payload.full_spectrum_raw,
        visible_raw=payload.visible_raw,
        gain=payload.gain,
        integration_time_ms=payload.integration_time_ms,
        sensor_status="demo" if payload.is_simulated else payload.sensor_status,
        location=payload.location or device.location,
        is_simulated=payload.is_simulated,
        recorded_at=recorded_at,
    )
    db.add(reading)
    db.commit()
    db.refresh(reading)
    return reading


def get_latest_sensor_state(
    db: Session,
    device_id: Optional[str] = None,
    include_simulated: bool = False,
) -> Dict[str, Any]:
    """Return latest sensor reading and honest connection state."""
    query = db.query(SensorReading)
    if device_id:
        query = query.filter(SensorReading.device_id == device_id)
    if not include_simulated:
        query = query.filter(SensorReading.is_simulated.is_(False))

    latest = query.order_by(SensorReading.recorded_at.desc()).first()
    threshold = get_settings().stellaris_sensor_offline_seconds
    now = datetime.now(timezone.utc)

    if not latest:
        return {
            "available": False,
            "connection_status": "awaiting_data",
            "status_message": "Awaiting ESP32 + TSL2591 sensor connection",
            "reading": None,
            "measurement_note": (
                "TSL2591 measures local ambient illuminance in lux for relative light-condition "
                "monitoring; it is not a calibrated astronomical sky-brightness (SQM) magnitude."
            ),
        }

    recorded_utc = ensure_utc(latest.recorded_at)
    age_sec = max(0.0, (now - recorded_utc).total_seconds())

    if latest.is_simulated:
        conn_status = "simulated"
        msg = "Displaying clearly labelled simulated demo telemetry"
    elif latest.sensor_status in ("error", "saturated") and age_sec <= threshold:
        conn_status = "error"
        msg = "Sensor reported an error or saturated signal"
    elif age_seconds_is_connected(age_sec, threshold):
        conn_status = "connected"
        msg = f"Live telemetry active ({int(age_sec)}s ago)"
    else:
        conn_status = "disconnected"
        msg = f"Last reading received {int(age_sec // 60)}m {int(age_sec % 60)}s ago (offline threshold {threshold}s)"

    return {
        "available": True,
        "connection_status": conn_status,
        "status_message": msg,
        "age_seconds": round(age_sec, 1),
        "reading": {
            "id": latest.id,
            "device_id": latest.device_id,
            "lux": latest.lux,
            "ir_raw": latest.ir_raw,
            "full_spectrum_raw": latest.full_spectrum_raw,
            "visible_raw": latest.visible_raw,
            "gain": latest.gain,
            "integration_time_ms": latest.integration_time_ms,
            "sensor_status": latest.sensor_status,
            "location": latest.location,
            "is_simulated": latest.is_simulated,
            "recorded_at": recorded_utc.isoformat(),
        },
        "measurement_note": (
            "TSL2591 measures local ambient illuminance in lux for relative light-condition "
            "monitoring; it is not a calibrated astronomical sky-brightness (SQM) magnitude."
        ),
    }


def age_seconds_is_connected(age_sec: float, threshold: int) -> bool:
    return age_sec <= threshold


def get_sensor_history(
    db: Session,
    device_id: Optional[str] = None,
    hours: int = 24,
    limit: int = 300,
    include_simulated: bool = False,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
) -> List[SensorReading]:
    query = db.query(SensorReading)
    if device_id:
        query = query.filter(SensorReading.device_id == device_id)
    if not include_simulated:
        query = query.filter(SensorReading.is_simulated.is_(False))
    if start_time:
        query = query.filter(SensorReading.recorded_at >= start_time)
    elif hours > 0:
        cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
        query = query.filter(SensorReading.recorded_at >= cutoff)
    if end_time:
        query = query.filter(SensorReading.recorded_at <= end_time)

    rows = query.order_by(SensorReading.recorded_at.desc()).limit(limit).all()
    return list(reversed(rows))
