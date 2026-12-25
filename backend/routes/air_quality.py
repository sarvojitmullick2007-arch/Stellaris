"""Air quality monitoring routes (CPCB / Open-Meteo / Manual / Cache)."""

from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import AppSettings
from backend.schemas import AirQualityOut, ManualAirQualityIn
from backend.services.air_quality_service import (
    fetch_and_store_live_aqi,
    get_aqi_history,
    get_latest_cached_aqi,
    record_manual_aqi,
)
from backend.utils.validators import ensure_utc

router = APIRouter(prefix="/api/air-quality", tags=["Air Quality"])


@router.get("/current", response_model=AirQualityOut)
async def get_current_air_quality(
    refresh: bool = False,
    city: Optional[str] = None,
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    db: Session = Depends(get_db),
):
    """Retrieve current AQI & PM2.5, transparently distinguishing live, cached, manual, or unavailable."""
    cfg = db.query(AppSettings).first()
    target_city = city or (cfg.cpcb_city if cfg else "Bengaluru")
    lat = latitude if latitude is not None else (cfg.latitude if cfg else 12.9716)
    lon = longitude if longitude is not None else (cfg.longitude if cfg else 77.5946)

    if refresh:
        return await fetch_and_store_live_aqi(db, city=target_city, latitude=lat, longitude=lon)

    cached = get_latest_cached_aqi(db, target_city)
    if cached:
        mode = cached.data_mode if cached.data_mode in {"manual", "live"} else "cached"
        return AirQualityOut(
            id=cached.id,
            location=cached.location,
            station_name=cached.station_name,
            aqi=cached.aqi,
            aqi_category=cached.aqi_category,
            pm25=cached.pm25,
            pm10=cached.pm10,
            source_name=cached.source_name,
            data_mode="manual" if cached.data_mode == "manual" else "cached",
            recorded_at=ensure_utc(cached.recorded_at),
            status_message="Displaying latest stored record. Click Refresh Live Feed to query providers.",
        )

    return await fetch_and_store_live_aqi(db, city=target_city, latitude=lat, longitude=lon)


@router.post("/refresh", response_model=AirQualityOut)
async def refresh_air_quality(
    city: Optional[str] = None,
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    db: Session = Depends(get_db),
):
    """Trigger an on-demand fetch from configured air-quality providers."""
    cfg = db.query(AppSettings).first()
    target_city = city or (cfg.cpcb_city if cfg else "Bengaluru")
    lat = latitude if latitude is not None else (cfg.latitude if cfg else 12.9716)
    lon = longitude if longitude is not None else (cfg.longitude if cfg else 77.5946)
    return await fetch_and_store_live_aqi(db, city=target_city, latitude=lat, longitude=lon)


@router.post("/manual", response_model=AirQualityOut, status_code=201)
def create_manual_aqi(payload: ManualAirQualityIn, db: Session = Depends(get_db)):
    """Log a verified local CPCB station reading manually."""
    return record_manual_aqi(db, payload)


@router.get("/history")
def read_aqi_history(
    location: Optional[str] = None,
    limit: int = Query(default=100, ge=1, le=500),
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    db: Session = Depends(get_db),
):
    rows = get_aqi_history(
        db,
        location=location,
        limit=limit,
        start_time=ensure_utc(start_time),
        end_time=ensure_utc(end_time),
    )
    return {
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
