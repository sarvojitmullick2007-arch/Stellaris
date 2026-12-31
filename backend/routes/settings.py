"""Settings, Overview aggregation, and Historical Data query/export routes."""

import csv
from datetime import datetime, timezone
import io
import json
from typing import Optional
from fastapi import HTTPException, APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import (
    AirQualityReading,
    AppSettings,
    AstronomyRecord,
    DeviceStatusLog,
    ObservationSummary,
    SensorReading,
    SkyImageAnalysis,
)
from backend.schemas import AppSettingsOut, AppSettingsUpdate
from backend.services.air_quality_service import get_aqi_history, get_latest_cached_aqi
from backend.services.astronomy_service import compute_astronomy_conditions
from backend.services.device_service import list_devices
from backend.services.image_analysis_service import get_sky_history
from backend.services.sensor_service import get_dashboard_sensor_state, get_latest_sensor_state, get_sensor_history, hardware_connection
from backend.utils.validators import ensure_utc, site_utc, parse_timezone

router = APIRouter(prefix="/api", tags=["Platform"])


@router.get("/settings", response_model=AppSettingsOut)
def get_app_settings(db: Session = Depends(get_db)):
    cfg = db.query(AppSettings).first()
    return cfg


@router.put("/settings", response_model=AppSettingsOut)
def update_app_settings(payload: AppSettingsUpdate, db: Session = Depends(get_db)):
    cfg = db.query(AppSettings).first()
    for field, value in payload.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(cfg, field, value)
    cfg.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(cfg)
    return cfg


@router.get("/overview")
def get_overview_snapshot(
    target_object: str = "Jupiter",
    db: Session = Depends(get_db),
):
    """Aggregate real sensor, AQI, sky image, Skyfield astronomy, and device status."""
    cfg = db.query(AppSettings).first()
    lat = cfg.latitude if cfg else 12.9716
    lon = cfg.longitude if cfg else 77.5946
    elev = cfg.elevation_m if cfg else 920.0
    loc = cfg.location_name if cfg else "Bengaluru, India"
    tz = cfg.timezone if cfg else "Asia/Kolkata"
    city = cfg.cpcb_city if cfg else "Bengaluru"

    try:
        parse_timezone(tz)
    except ValueError:
        tz = "UTC"
    hardware_active, hardware_id = hardware_connection(db)
    sensor_latest = get_dashboard_sensor_state(db) if hardware_active else get_latest_sensor_state(db, include_simulated=False)
    sensor_history = get_sensor_history(
        db,
        device_id=hardware_id if hardware_active else None,
        hours=24,
        limit=60,
        include_simulated=hardware_active,
        simulated_only=hardware_active,
    )
    devices = list_devices(db)

    latest_aqi = get_latest_cached_aqi(db, city)
    aqi_history = get_aqi_history(db, limit=30)

    sky_recent = get_sky_history(db, limit=4, saved_only=True)
    latest_sky = sky_recent[0].model_dump(mode="json") if sky_recent else None

    astro = compute_astronomy_conditions(
        latitude=lat,
        longitude=lon,
        elevation_m=elev,
        location_name=loc,
        timezone_name=tz,
        target_object=target_object,
    ).model_dump()

    connected_devices = sum(1 for d in devices if d.connection_status == "connected")

    return {
        "location": loc,
        "coordinates": {"latitude": lat, "longitude": lon, "elevation_m": elev, "timezone": tz},
        "ambient_light": sensor_latest,
        "air_quality": {
            "available": latest_aqi is not None and latest_aqi.aqi is not None,
            "aqi": latest_aqi.aqi if latest_aqi else None,
            "aqi_category": latest_aqi.aqi_category if latest_aqi else "Unavailable",
            "pm25": latest_aqi.pm25 if latest_aqi else None,
            "pm10": latest_aqi.pm10 if latest_aqi else None,
            "station_name": latest_aqi.station_name if latest_aqi else None,
            "location": latest_aqi.location if latest_aqi else city,
            "source_name": latest_aqi.source_name if latest_aqi else "No connected provider",
            "data_mode": ("manual" if latest_aqi.data_mode == "manual" else "cached") if latest_aqi else "unavailable",
            "recorded_at": ensure_utc(latest_aqi.recorded_at).isoformat() if latest_aqi else None,
        },
        "sky_analysis": {
            "latest": latest_sky,
            "recent": [s.model_dump(mode="json") for s in sky_recent],
        },
        "astronomy": astro,
        "devices": {
            "total": len(devices),
            "connected": connected_devices,
            "items": [d.model_dump(mode="json") for d in devices],
        },
        "charts": {
            "lux_history": [
                {"recorded_at": ensure_utc(r.recorded_at).isoformat(), "lux": r.lux, "device_id": r.device_id}
                for r in sensor_history if r.sensor_status not in ("error", "saturated")
            ],
            "aqi_history": [
                {
                    "recorded_at": ensure_utc(r.recorded_at).isoformat(),
                    "aqi": r.aqi,
                    "pm25": r.pm25,
                    "data_mode": r.data_mode,
                }
                for r in aqi_history
            ],
        },
    }


@router.get("/history/all")
def query_historical_data(
    data_type: str = Query(default="sensors", pattern=r"^(sensors|air_quality|sky_images|astronomy|observations|device_logs)$"),
    location: Optional[str] = None,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    include_simulated: bool = False,
    limit: int = Query(default=200, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    """Unified historical query endpoint across all stored SQLite tables."""
    cfg = db.query(AppSettings).first()
    zone = cfg.timezone if cfg else "UTC"
    try:
        s_utc = site_utc(start_time, zone)
        e_utc = site_utc(end_time, zone)
        if s_utc and e_utc and s_utc > e_utc:
            raise ValueError("Start time must precede end time.")
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc

    if data_type == "sensors":
        q = db.query(SensorReading)
        if not include_simulated:
            q = q.filter(SensorReading.is_simulated.is_(False))
        if location:
            q = q.filter(SensorReading.location.ilike(f"%{location}%"))
        if s_utc:
            q = q.filter(SensorReading.recorded_at >= s_utc)
        if e_utc:
            q = q.filter(SensorReading.recorded_at <= e_utc)
        rows = q.order_by(SensorReading.recorded_at.desc()).limit(limit).all()
        rows = list(reversed(rows))
        return {
            "data_type": "sensors",
            "count": len(rows),
            "records": [
                {
                    "id": r.id,
                    "device_id": r.device_id,
                    "lux": r.lux,
                    "sensor_status": r.sensor_status,
                    "location": r.location,
                    "is_simulated": r.is_simulated,
                    "recorded_at": ensure_utc(r.recorded_at).isoformat(),
                }
                for r in rows
            ],
        }

    if data_type == "air_quality":
        q = db.query(AirQualityReading)
        if location:
            q = q.filter(AirQualityReading.location.ilike(f"%{location}%"))
        if s_utc:
            q = q.filter(AirQualityReading.recorded_at >= s_utc)
        if e_utc:
            q = q.filter(AirQualityReading.recorded_at <= e_utc)
        rows = list(reversed(q.order_by(AirQualityReading.recorded_at.desc()).limit(limit).all()))
        return {
            "data_type": "air_quality",
            "count": len(rows),
            "records": [
                {
                    "id": r.id,
                    "location": r.location,
                    "station_name": r.station_name,
                    "aqi": r.aqi,
                    "aqi_category": r.aqi_category,
                    "pm25": r.pm25,
                    "pm10": r.pm10,
                    "source_name": r.source_name,
                    "data_mode": r.data_mode,
                    "recorded_at": ensure_utc(r.recorded_at).isoformat(),
                }
                for r in rows
            ],
        }

    if data_type == "sky_images":
        q = db.query(SkyImageAnalysis)
        if location:
            q = q.filter(SkyImageAnalysis.location.ilike(f"%{location}%"))
        if s_utc:
            q = q.filter(SkyImageAnalysis.analyzed_at >= s_utc)
        if e_utc:
            q = q.filter(SkyImageAnalysis.analyzed_at <= e_utc)
        rows = list(reversed(q.order_by(SkyImageAnalysis.analyzed_at.desc()).limit(limit).all()))
        return {
            "data_type": "sky_images",
            "count": len(rows),
            "records": [
                {
                    "id": r.id,
                    "filename": r.filename,
                    "location": r.location,
                    "brightness_pct": r.brightness_pct,
                    "rms_contrast": r.rms_contrast,
                    "estimated_cloud_cover_pct": r.estimated_cloud_cover_pct,
                    "bright_point_candidates": r.bright_point_candidates,
                    "recorded_at": ensure_utc(r.analyzed_at).isoformat(),
                }
                for r in rows
            ],
        }

    if data_type == "astronomy":
        q = db.query(AstronomyRecord)
        if location:
            q = q.filter(AstronomyRecord.location.ilike(f"%{location}%"))
        if s_utc:
            q = q.filter(AstronomyRecord.observation_time >= s_utc)
        if e_utc:
            q = q.filter(AstronomyRecord.observation_time <= e_utc)
        rows = list(reversed(q.order_by(AstronomyRecord.observation_time.desc()).limit(limit).all()))
        return {
            "data_type": "astronomy",
            "count": len(rows),
            "records": [
                {
                    "id": r.id,
                    "location": r.location,
                    "target_object": r.target_object,
                    "altitude_deg": r.altitude_deg,
                    "azimuth_deg": r.azimuth_deg,
                    "moon_phase_name": r.moon_phase_name,
                    "moon_illumination_pct": r.moon_illumination_pct,
                    "recorded_at": ensure_utc(r.observation_time).isoformat(),
                }
                for r in rows
            ],
        }

    if data_type == "observations":
        q = db.query(ObservationSummary)
        if location:
            q = q.filter(ObservationSummary.location.ilike(f"%{location}%"))
        if s_utc:
            q = q.filter(ObservationSummary.observation_time >= s_utc)
        if e_utc:
            q = q.filter(ObservationSummary.observation_time <= e_utc)
        rows = list(reversed(q.order_by(ObservationSummary.observation_time.desc()).limit(limit).all()))
        return {
            "data_type": "observations",
            "count": len(rows),
            "records": [
                {
                    "id": r.id,
                    "location": r.location,
                    "target_object": r.target_object,
                    "ambient_lux": r.ambient_lux,
                    "aqi": r.aqi,
                    "cloud_cover_pct": r.cloud_cover_pct,
                    "indicative_index": r.indicative_index,
                    "assessment_label": r.assessment_label,
                    "recorded_at": ensure_utc(r.observation_time).isoformat(),
                }
                for r in rows
            ],
        }

    # device_logs
    q = db.query(DeviceStatusLog)
    if s_utc:
        q = q.filter(DeviceStatusLog.recorded_at >= s_utc)
    if e_utc:
        q = q.filter(DeviceStatusLog.recorded_at <= e_utc)
    rows = list(reversed(q.order_by(DeviceStatusLog.recorded_at.desc()).limit(limit).all()))
    return {
        "data_type": "device_logs",
        "count": len(rows),
        "records": [
            {
                "id": r.id,
                "device_id": r.device_id,
                "status": r.status,
                "details": r.details,
                "recorded_at": ensure_utc(r.recorded_at).isoformat(),
            }
            for r in rows
        ],
    }


@router.get("/history/export/csv")
def export_historical_csv(
    data_type: str = Query(default="sensors", pattern=r"^(sensors|air_quality|sky_images|astronomy|observations|device_logs)$"),
    location: Optional[str] = None,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    include_simulated: bool = False,
    db: Session = Depends(get_db),
):
    data = query_historical_data(
        data_type=data_type,
        location=location,
        start_time=start_time,
        end_time=end_time,
        include_simulated=include_simulated,
        limit=1000,
        db=db,
    )
    records = data["records"]
    buf = io.StringIO()
    writer = csv.writer(buf)
    if records:
        headers = list(records[0].keys())
        writer.writerow(headers)
        for rec in records:
            writer.writerow([rec.get(h) for h in headers])
    else:
        writer.writerow(["No records found for selected filters"])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="stellaris_{data_type}_history.csv"'},
    )
