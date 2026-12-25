"""Night-sky photograph upload and OpenCV analysis routes."""

from pathlib import Path
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from backend.config import PROCESSED_DIR, UPLOADS_DIR
from backend.database import get_db
from backend.models import AppSettings, SkyImageAnalysis
from backend.schemas import SkyAnalysisOut
from backend.services.image_analysis_service import analyze_sky_image, get_sky_history

router = APIRouter(prefix="/api/sky", tags=["Sky Analysis"])


@router.post("/analyze", response_model=SkyAnalysisOut, status_code=201)
async def analyze_uploaded_sky_image(
    file: UploadFile = File(...),
    location: Optional[str] = Form(default=None),
    notes: Optional[str] = Form(default=None),
    save_to_history: bool = Form(default=True),
    db: Session = Depends(get_db),
):
    """Upload and analyze a smartphone night-sky photograph with OpenCV."""
    cfg = db.query(AppSettings).first()
    loc = location or (cfg.location_name if cfg else None)

    content = await file.read()
    if len(content) > 15 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image exceeds 15 MB upload limit.")

    try:
        return analyze_sky_image(
            db=db,
            file_bytes=content,
            original_filename=file.filename or "sky.jpg",
            location=loc,
            notes=notes,
            save_to_history=save_to_history,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/history")
def list_sky_analyses(
    limit: int = Query(default=50, ge=1, le=200),
    saved_only: bool = False,
    db: Session = Depends(get_db),
):
    items = get_sky_history(db, limit=limit, saved_only=saved_only)
    return {"count": len(items), "items": [i.model_dump(mode="json") for i in items]}


@router.patch("/{analysis_id}/save")
def toggle_save_analysis(analysis_id: int, saved: bool = True, db: Session = Depends(get_db)):
    row = db.query(SkyImageAnalysis).filter(SkyImageAnalysis.id == analysis_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Sky analysis record not found.")
    row.saved_to_history = saved
    db.commit()
    return {"id": row.id, "saved_to_history": row.saved_to_history}


@router.get("/files/{kind}/{filename}")
def serve_sky_image(kind: str, filename: str):
    """Serve original or processed sky images safely without path traversal."""
    safe_name = Path(filename).name
    if kind == "original":
        target = UPLOADS_DIR / safe_name
    elif kind == "processed":
        target = PROCESSED_DIR / safe_name
    else:
        raise HTTPException(status_code=400, detail="Invalid file category.")

    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="Image file not found.")
    return FileResponse(str(target))
