"""Report preview, CSV download, and PDF export routes."""

from datetime import datetime
from typing import Optional
from fastapi import HTTPException, APIRouter, Depends, Response
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import AppSettings
from backend.services.report_service import collect_report_data, render_report_csv, render_report_pdf
from backend.utils.validators import site_utc

router = APIRouter(prefix="/api/reports", tags=["Reports"])


def _build_report(
    db: Session,
    location: Optional[str],
    start_time: Optional[datetime],
    end_time: Optional[datetime],
    include_sensors: bool,
    include_air_quality: bool,
    include_sky_images: bool,
    include_astronomy: bool,
):
    cfg = db.query(AppSettings).first()
    loc = location or (cfg.location_name if cfg else "Bengaluru, India")
    lat = cfg.latitude if cfg else 12.9716
    lon = cfg.longitude if cfg else 77.5946
    elev = cfg.elevation_m if cfg else 920.0
    tz = cfg.timezone if cfg else "Asia/Kolkata"

    try:
        start = site_utc(start_time, tz)
        end = site_utc(end_time, tz)
        if start and end and start > end:
            raise ValueError("Start time must precede end time.")
        return collect_report_data(
            db=db,
            location=loc,
            latitude=lat,
            longitude=lon,
            elevation_m=elev,
            timezone_name=tz,
            start_time=start,
            end_time=end,
            include_sensors=include_sensors,
            include_air_quality=include_air_quality,
            include_sky_images=include_sky_images,
            include_astronomy=include_astronomy,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.get("/preview")
def preview_report(
    location: Optional[str] = None,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    include_sensors: bool = True,
    include_air_quality: bool = True,
    include_sky_images: bool = True,
    include_astronomy: bool = True,
    db: Session = Depends(get_db),
):
    """Return structured observation report JSON built from actual stored data."""
    return _build_report(
        db, location, start_time, end_time,
        include_sensors, include_air_quality, include_sky_images, include_astronomy,
    )


@router.get("/export/csv")
def export_report_csv(
    location: Optional[str] = None,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    include_sensors: bool = True,
    include_air_quality: bool = True,
    include_sky_images: bool = True,
    include_astronomy: bool = True,
    db: Session = Depends(get_db),
):
    report = _build_report(
        db, location, start_time, end_time,
        include_sensors, include_air_quality, include_sky_images, include_astronomy,
    )
    csv_body = render_report_csv(report)
    return Response(
        content=csv_body,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="stellaris_observation_report.csv"'},
    )


@router.get("/export/pdf")
def export_report_pdf(
    location: Optional[str] = None,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    include_sensors: bool = True,
    include_air_quality: bool = True,
    include_sky_images: bool = True,
    include_astronomy: bool = True,
    db: Session = Depends(get_db),
):
    report = _build_report(
        db, location, start_time, end_time,
        include_sensors, include_air_quality, include_sky_images, include_astronomy,
    )
    pdf_bytes = render_report_pdf(report)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="stellaris_observation_report.pdf"'},
    )
