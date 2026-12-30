"""Device registration, status determination, and status history logging."""

from datetime import datetime, timezone
from typing import List, Optional
from sqlalchemy.orm import Session

from backend.config import get_settings
from backend.models import Device, DeviceStatusLog, SensorReading
from backend.schemas import DeviceCreate, DeviceOut, DeviceUpdate
from backend.utils.validators import ensure_utc


def compute_connection_status(device: Device, latest_real_reading: Optional[SensorReading]) -> str:
    """Compute true hardware connection state without fabricating connectivity."""
    if not device.is_active:
        return "disabled"
    if device.last_seen_at is None or latest_real_reading is None:
        return "awaiting_data"

    last_seen = ensure_utc(device.last_seen_at)
    age_seconds = (datetime.now(timezone.utc) - last_seen).total_seconds()
    threshold = get_settings().stellaris_sensor_offline_seconds

    if latest_real_reading.sensor_status in ("error", "saturated") and age_seconds <= threshold:
        return "error"
    if age_seconds <= threshold:
        return "connected"
    return "disconnected"


def serialize_device(db: Session, device: Device) -> DeviceOut:
    latest_real = (
        db.query(SensorReading)
        .filter(SensorReading.device_id == device.device_id, SensorReading.is_simulated.is_(False))
        .order_by(SensorReading.recorded_at.desc())
        .first()
    )
    status = compute_connection_status(device, latest_real)
    return DeviceOut(
        id=device.id,
        device_id=device.device_id,
        name=device.name,
        sensor_type=device.sensor_type,
        location=device.location,
        firmware_version=device.firmware_version,
        notes=device.notes,
        is_active=device.is_active,
        connection_status=status,
        last_seen_at=ensure_utc(device.last_seen_at),
        created_at=ensure_utc(device.created_at),
        latest_lux=latest_real.lux if latest_real and latest_real.sensor_status not in ("error", "saturated") else None,
        latest_sensor_status=latest_real.sensor_status if latest_real else None,
    )


def list_devices(db: Session) -> List[DeviceOut]:
    devices = db.query(Device).order_by(Device.created_at.asc()).all()
    return [serialize_device(db, d) for d in devices]


def get_device_by_identifier(db: Session, device_id: str) -> Optional[Device]:
    return db.query(Device).filter(Device.device_id == device_id).first()


def create_device(db: Session, payload: DeviceCreate) -> DeviceOut:
    device = Device(
        device_id=payload.device_id.strip(),
        name=payload.name.strip(),
        sensor_type=payload.sensor_type.strip(),
        location=payload.location.strip() if payload.location else None,
        firmware_version=payload.firmware_version.strip() if payload.firmware_version else None,
        notes=payload.notes.strip() if payload.notes else None,
        is_active=True,
    )
    db.add(device)
    db.add(
        DeviceStatusLog(
            device_id=device.device_id,
            status="registered",
            details=f"Registered {device.sensor_type} device '{device.name}'",
        )
    )
    db.commit()
    db.refresh(device)
    return serialize_device(db, device)


def update_device(db: Session, device: Device, payload: DeviceUpdate) -> DeviceOut:
    if payload.name is not None:
        device.name = payload.name.strip()
    if payload.location is not None:
        device.location = payload.location.strip() or None
    if payload.firmware_version is not None:
        device.firmware_version = payload.firmware_version.strip() or None
    if payload.notes is not None:
        device.notes = payload.notes.strip() or None
    if payload.is_active is not None:
        device.is_active = payload.is_active
        db.add(
            DeviceStatusLog(
                device_id=device.device_id,
                status="enabled" if payload.is_active else "disabled",
                details="Device active state updated via management UI",
            )
        )
    db.commit()
    db.refresh(device)
    return serialize_device(db, device)


def delete_device(db: Session, device: Device) -> None:
    db.delete(device)
    db.commit()
