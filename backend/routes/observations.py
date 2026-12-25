"""Observation Planner routes combining environmental, image, and Skyfield data."""

import json
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import AppSettings, ObservationSummary
from backend.schemas import ObservationPlanRequest
from backend.services.observation_service import generate_observation_plan
from backend.utils.validators import ensure_utc

router = APIRouter(prefix="/api/observations", tags=["Observation Planner"])


@router.post("/plan")
def plan_observation(payload: ObservationPlanRequest, db: Session = Depends(get_db)):
    """Evaluate observation conditions using real sensor, AQI, sky image, and Skyfield data."""
    cfg = db.query(AppSettings).first()
    try:
        return generate_observation_plan(
            db=db,
            req=payload,
            default_location=cfg.location_name if cfg else "Bengaluru, India",
            default_lat=cfg.latitude if cfg else 12.9716,
            default_lon=cfg.longitude if cfg else 77.5946,
            default_elev=cfg.elevation_m if cfg else 920.0,
            default_tz=cfg.timezone if cfg else "Asia/Kolkata",
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/history")
def list_observation_summaries(limit: int = Query(default=50, ge=1, le=200), db: Session = Depends(get_db)):
    rows = db.query(ObservationSummary).order_by(ObservationSummary.created_at.desc()).limit(limit).all()
    return {
        "count": len(rows),
        "summaries": [
            {
                "id": r.id,
                "location": r.location,
                "target_object": r.target_object,
                "observation_time": ensure_utc(r.observation_time).isoformat(),
                "ambient_lux": r.ambient_lux,
                "aqi": r.aqi,
                "pm25": r.pm25,
                "cloud_cover_pct": r.cloud_cover_pct,
                "moon_illumination_pct": r.moon_illumination_pct,
                "target_altitude_deg": r.target_altitude_deg,
                "indicative_index": r.indicative_index,
                "assessment_label": r.assessment_label,
                "factors": json.loads(r.factors_json),
                "data_sources": json.loads(r.data_sources_json),
                "created_at": ensure_utc(r.created_at).isoformat(),
            }
            for r in rows
        ],
    }
