"""Sensor ingestion, query, and connection state service for ESP32 + TSL2591."""

from datetime import datetime, timedelta, timezone
import math
import random
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from backend.config import get_settings
from backend.models import Device, DeviceStatusLog, SensorReading
from backend.schemas import SensorHeartbeatIn, SensorReadingIn
from backend.utils.validators import ensure_utc

SIMULATED_TSL2591_DATA = "SIMULATED_TSL2591_DATA"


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
        source_tag=SIMULATED_TSL2591_DATA if payload.is_simulated else None,
        recorded_at=recorded_at,
    )
    db.add(reading)
    db.commit()
    db.refresh(reading)
    return reading


def ingest_hardware_heartbeat(db: Session, payload: SensorHeartbeatIn) -> Device:
    """Record an ESP32 communication heartbeat without interpreting its input signal as sensor data."""
    now = datetime.now(timezone.utc)
    device = db.query(Device).filter(Device.device_id == payload.device_id).first()
    if not device:
        device = Device(
            device_id=payload.device_id,
            name=f"Auto-registered {payload.device_id}",
            sensor_type="TSL2591",
            location=payload.location,
            notes="Registered from ESP32 heartbeat",
            is_active=True,
        )
        db.add(device)
        db.flush()
    previous = ensure_utc(device.last_seen_at) if device.last_seen_at else None
    was_offline = previous is None or (now - previous).total_seconds() > get_settings().stellaris_sensor_offline_seconds
    device.last_seen_at = now
    if payload.location and not device.location:
        device.location = payload.location
    if was_offline:
        db.add(DeviceStatusLog(
            device_id=device.device_id,
            status="connected",
            details="ESP32 heartbeat received",
            recorded_at=now,
        ))
    db.commit()
    db.refresh(device)
    return device


def hardware_connection(db: Session, device_id: Optional[str] = None) -> tuple[bool, Optional[str]]:
    """Return active hardware presence from recent non-simulated telemetry or heartbeat."""
    threshold = get_settings().stellaris_sensor_offline_seconds
    now = datetime.now(timezone.utc)
    latest_reading = db.query(SensorReading).filter(
        SensorReading.is_simulated.is_(False), SensorReading.sensor_status != "error"
    )
    latest_device = db.query(Device).filter(Device.is_active.is_(True), Device.last_seen_at.is_not(None))
    if device_id:
        latest_reading = latest_reading.filter(SensorReading.device_id == device_id)
        latest_device = latest_device.filter(Device.device_id == device_id)
    reading = latest_reading.order_by(SensorReading.recorded_at.desc()).first()
    device = latest_device.order_by(Device.last_seen_at.desc()).first()
    candidates = [(reading.device_id, ensure_utc(reading.recorded_at))] if reading else []
    if device:
        candidates.append((device.device_id, ensure_utc(device.last_seen_at)))
    active = [(identifier, at) for identifier, at in candidates if at and (now - at).total_seconds() <= threshold]
    if not active:
        return False, None
    return True, max(active, key=lambda item: item[1])[0]


def create_simulated_tsl2591_sample(db: Session, device_id: str) -> SensorReading:
    """Create a TSL2591-shaped sample independently of hardware signal values."""
    phase = datetime.now(timezone.utc).timestamp() / 45.0
    full = max(90, int(260 + 75 * math.sin(phase) + random.uniform(-18, 18)))
    infrared = max(12, min(full - 20, int(full * (0.20 + random.uniform(-0.025, 0.025)))) )
    visible = full - infrared
    lux = max(0.05, round(visible * 0.0021 + random.uniform(-0.025, 0.025), 3))
    return ingest_sensor_reading(db, SensorReadingIn(
        device_id=device_id,
        lux=lux,
        ir_raw=infrared,
        full_spectrum_raw=full,
        visible_raw=visible,
        gain="HIGH",
        integration_time_ms=400,
        sensor_status="demo",
        location="Simulated TSL2591",
        is_simulated=True,
    ))


def get_dashboard_sensor_state(db: Session, device_id: Optional[str] = None) -> Dict[str, Any]:
    """Show simulated TSL2591 samples only while a real ESP32 heartbeat is fresh."""
    connected, hardware_id = hardware_connection(db, device_id)
    if not connected or not hardware_id:
        return get_latest_sensor_state(db, device_id=device_id, include_simulated=False)
    latest = db.query(SensorReading).filter(
        SensorReading.device_id == hardware_id,
        SensorReading.is_simulated.is_(True),
        SensorReading.source_tag == SIMULATED_TSL2591_DATA,
    ).order_by(SensorReading.recorded_at.desc()).first()
    if not latest:
        return {
            "available": False,
            "connection_status": "connected",
            "status_message": "ESP32 connection verified. Preparing simulated TSL2591 telemetry.",
            "reading": None,
            "measurement_note": "TSL2591 measurements are simulated demo data while hardware connectivity is verified.",
        }
    age_sec = max(0.0, (datetime.now(timezone.utc) - ensure_utc(latest.recorded_at)).total_seconds())
    return {
        "available": True,
        "connection_status": "connected",
        "status_message": "ESP32 connection verified. Displaying simulated TSL2591 telemetry.",
        "age_seconds": round(age_sec, 1),
        "reading": {
            "id": latest.id, "device_id": latest.device_id, "lux": latest.lux,
            "ir_raw": latest.ir_raw, "full_spectrum_raw": latest.full_spectrum_raw,
            "visible_raw": latest.visible_raw, "gain": latest.gain,
            "integration_time_ms": latest.integration_time_ms, "sensor_status": latest.sensor_status,
            "location": latest.location, "is_simulated": True,
            "source_tag": SIMULATED_TSL2591_DATA,
            "recorded_at": ensure_utc(latest.recorded_at).isoformat(),
        },
        "measurement_note": "TSL2591 measurements are simulated demo data while hardware connectivity is verified.",
    }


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
        device_query = db.query(Device).filter(Device.is_active.is_(True), Device.last_seen_at.is_not(None))
        if device_id:
            device_query = device_query.filter(Device.device_id == device_id)
        last_device = device_query.order_by(Device.last_seen_at.desc()).first()
        if last_device:
            last_seen = ensure_utc(last_device.last_seen_at)
            age_sec = max(0.0, (now - last_seen).total_seconds())
            return {
                "available": False,
                "connection_status": "disconnected",
                "status_message": f"Last ESP32 heartbeat received {int(age_sec // 60)}m {int(age_sec % 60)}s ago (offline threshold {threshold}s)",
                "age_seconds": round(age_sec, 1),
                "reading": None,
                "measurement_note": (
                    "TSL2591 measures local ambient illuminance in lux for relative light-condition "
                    "monitoring; it is not a calibrated astronomical sky-brightness (SQM) magnitude."
                ),
            }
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
            "source_tag": latest.source_tag,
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
    simulated_only: bool = False,
) -> List[SensorReading]:
    query = db.query(SensorReading)
    if device_id:
        query = query.filter(SensorReading.device_id == device_id)
    if not include_simulated:
        query = query.filter(SensorReading.is_simulated.is_(False))
    if simulated_only:
        query = query.filter(SensorReading.is_simulated.is_(True), SensorReading.source_tag == SIMULATED_TSL2591_DATA)
    if start_time:
        query = query.filter(SensorReading.recorded_at >= start_time)
    elif hours > 0:
        cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
        query = query.filter(SensorReading.recorded_at >= cutoff)
    if end_time:
        query = query.filter(SensorReading.recorded_at <= end_time)

    rows = query.order_by(SensorReading.recorded_at.desc()).limit(limit).all()
    return list(reversed(rows))
