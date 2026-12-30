"""Skyfield astronomical calculation routes."""

from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import AppSettings, AstronomyRecord
from backend.schemas import AstronomyConditionsOut
from backend.services.astronomy_service import SUPPORTED_OBJECTS, compute_astronomy_conditions
from backend.utils.validators import ensure_utc, parse_timezone

router = APIRouter(prefix="/api/astronomy", tags=["Astronomy"])


@router.get("/objects")
def list_supported_objects():
    return {"objects": list(SUPPORTED_OBJECTS.keys())}


@router.get("/conditions", response_model=AstronomyConditionsOut)
def get_astronomy_conditions(
    latitude: Optional[float] = Query(default=None, ge=-90.0, le=90.0),
    longitude: Optional[float] = Query(default=None, ge=-180.0, le=180.0),
    elevation_m: Optional[float] = Query(default=None, ge=-500.0, le=9000.0),
    location: Optional[str] = None,
    timezone: Optional[str] = None,
    observation_time: Optional[datetime] = None,
    target_object: str = "Jupiter",
    save_record: bool = False,
    db: Session = Depends(get_db),
):
    """Calculate celestial positions, moon phase, twilights, and 24h timeline using Skyfield."""
    cfg = db.query(AppSettings).first()
    lat = latitude if latitude is not None else (cfg.latitude if cfg else 12.9716)
    lon = longitude if longitude is not None else (cfg.longitude if cfg else 77.5946)
    elev = elevation_m if elevation_m is not None else (cfg.elevation_m if cfg else 920.0)
    loc = location or (cfg.location_name if cfg else "Bengaluru, India")
    tz = timezone or (cfg.timezone if cfg else "Asia/Kolkata")

    # Preserve the existing read-only fallback, reporting the effective zone.
    try:
        parse_timezone(tz)
    except ValueError:
        tz = "UTC"

    try:
        result = compute_astronomy_conditions(
            latitude=lat,
            longitude=lon,
            elevation_m=elev,
            location_name=loc,
            timezone_name=tz,
            observation_time=observation_time,
            target_object=target_object,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Astronomical calculation failed: {exc}") from exc

    if save_record:
        rec = AstronomyRecord(
            location=result.location,
            latitude=result.latitude,
            longitude=result.longitude,
            target_object=result.selected_object.name,
            observation_time=datetime.fromisoformat(result.observation_time_utc),
            altitude_deg=result.selected_object.altitude_deg,
            azimuth_deg=result.selected_object.azimuth_deg,
            distance_au=result.selected_object.distance_au,
            moon_phase_name=result.moon_phase_name,
            moon_illumination_pct=result.moon_illumination_pct,
            sunrise_iso=result.sunrise,
            sunset_iso=result.sunset,
            astro_twilight_end_iso=result.astronomical_twilight_end,
            astro_twilight_start_iso=result.astronomical_twilight_start,
        )
        db.add(rec)
        db.commit()

    return result


@router.get("/history")
def list_astronomy_records(limit: int = Query(default=50, ge=1, le=200), db: Session = Depends(get_db)):
    rows = db.query(AstronomyRecord).order_by(AstronomyRecord.created_at.desc()).limit(limit).all()
    return {
        "count": len(rows),
        "records": [
            {
                "id": r.id,
                "location": r.location,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "target_object": r.target_object,
                "observation_time": ensure_utc(r.observation_time).isoformat(),
                "altitude_deg": r.altitude_deg,
                "azimuth_deg": r.azimuth_deg,
                "distance_au": r.distance_au,
                "moon_phase_name": r.moon_phase_name,
                "moon_illumination_pct": r.moon_illumination_pct,
                "created_at": ensure_utc(r.created_at).isoformat(),
            }
            for r in rows
        ],
    }
