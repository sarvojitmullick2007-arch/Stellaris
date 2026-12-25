"""ESP32 + TSL2591 device registry and status history routes."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import DeviceStatusLog
from backend.schemas import DeviceCreate, DeviceOut, DeviceUpdate
from backend.services.device_service import (
    create_device,
    delete_device,
    get_device_by_identifier,
    list_devices,
    serialize_device,
    update_device,
)
from backend.utils.validators import ensure_utc

router = APIRouter(prefix="/api/devices", tags=["Devices"])


@router.get("", response_model=list[DeviceOut])
def get_all_devices(db: Session = Depends(get_db)):
    return list_devices(db)


@router.post("", response_model=DeviceOut, status_code=201)
def register_device(payload: DeviceCreate, db: Session = Depends(get_db)):
    existing = get_device_by_identifier(db, payload.device_id.strip())
    if existing:
        raise HTTPException(status_code=409, detail=f"Device '{payload.device_id}' is already registered.")
    return create_device(db, payload)


@router.get("/{device_id}", response_model=DeviceOut)
def get_single_device(device_id: str, db: Session = Depends(get_db)):
    device = get_device_by_identifier(db, device_id)
    if not device:
        raise HTTPException(status_code=404, detail="Device not found.")
    return serialize_device(db, device)


@router.patch("/{device_id}", response_model=DeviceOut)
def modify_device(device_id: str, payload: DeviceUpdate, db: Session = Depends(get_db)):
    device = get_device_by_identifier(db, device_id)
    if not device:
        raise HTTPException(status_code=404, detail="Device not found.")
    return update_device(db, device, payload)


@router.delete("/{device_id}", status_code=204)
def remove_device(device_id: str, db: Session = Depends(get_db)):
    device = get_device_by_identifier(db, device_id)
    if not device:
        raise HTTPException(status_code=404, detail="Device not found.")
    delete_device(db, device)
    return None


@router.get("/{device_id}/logs")
def get_device_status_logs(
    device_id: str,
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(DeviceStatusLog)
        .filter(DeviceStatusLog.device_id == device_id)
        .order_by(DeviceStatusLog.recorded_at.desc())
        .limit(limit)
        .all()
    )
    return {
        "device_id": device_id,
        "logs": [
            {
                "id": r.id,
                "status": r.status,
                "details": r.details,
                "recorded_at": ensure_utc(r.recorded_at).isoformat(),
            }
            for r in rows
        ],
    }
