"""Night-sky photograph upload and OpenCV analysis routes."""

from datetime import datetime
import logging
from pathlib import Path
import re
from typing import Optional
import uuid

from sqlalchemy.exc import SQLAlchemyError
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from backend.config import PROCESSED_DIR, UPLOADS_DIR
from backend.database import get_db
from backend.utils.validators import ensure_utc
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
    night_sky: bool = Form(default=False),
    db: Session = Depends(get_db),
):
    """Upload and analyze a smartphone night-sky photograph with OpenCV."""
    cfg = db.query(AppSettings).first()
    loc = location or (cfg.location_name if cfg else None)

    content = await file.read(15 * 1024 * 1024 + 1)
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
            night_sky=night_sky,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except (OSError, SQLAlchemyError) as exc:
        logging.exception("Image storage failed")
        raise HTTPException(500, "Cannot store image. Check storage permissions and free space.") from exc


@router.get("/history")
def list_sky_analyses(
    limit: int = Query(default=50, ge=1, le=200),
    saved_only: bool = False,
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    query = db.query(SkyImageAnalysis)
    if saved_only:
        query = query.filter(SkyImageAnalysis.saved_to_history.is_(True))
    items = get_sky_history(db, limit=limit, saved_only=saved_only, offset=offset)
    return {"count": len(items), "total": query.count(), "items": [i.model_dump(mode="json") for i in items]}


@router.patch("/{analysis_id}/save")
def toggle_save_analysis(analysis_id: int, saved: bool = True, db: Session = Depends(get_db)):
    row = db.query(SkyImageAnalysis).filter(SkyImageAnalysis.id == analysis_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Sky analysis record not found.")
    row.saved_to_history = saved
    db.commit()
    return {"id": row.id, "saved_to_history": row.saved_to_history}


def managed_file(kind: str, name: str) -> Path:
    if kind == "original":
        root, pattern = UPLOADS_DIR, r"orig_[a-f0-9]{12}\.(jpg|png)"
    elif kind == "processed":
        root, pattern = PROCESSED_DIR, r"proc_[a-f0-9]{12}\.jpg"
    else:
        raise HTTPException(400, "Invalid file category.")
    if not re.fullmatch(pattern, name):
        raise HTTPException(400, "Invalid managed image name.")
    path = root / name
    if (root.is_symlink() or root.resolve() != root.absolute() or path.is_symlink()
            or path.resolve().parent != root.resolve() or (path.exists() and not path.is_file())):
        raise HTTPException(400, "Invalid image storage path.")
    return path


@router.delete("/{analysis_id}")
def delete_analysis(analysis_id: int, analyzed_at: Optional[datetime] = None, db: Session = Depends(get_db)):
    """Only remove service-generated files owned exclusively by this record."""
    row = db.get(SkyImageAnalysis, analysis_id)
    if row is None:
        raise HTTPException(404, "Sky analysis no longer exists.")
    # SQLite can reuse a deleted integer ID. Reject a stale confirmation.
    if analyzed_at and ensure_utc(analyzed_at) != ensure_utc(row.analyzed_at):
        raise HTTPException(409, "Archive changed. Refresh before deleting.")
    staged = []
    try:
        others = db.query(SkyImageAnalysis.original_path, SkyImageAnalysis.processed_path).filter(
            SkyImageAnalysis.id != analysis_id)
        shared = {Path(value).resolve() for pair in others for value in pair}
        for kind, stored in [("original", row.original_path), ("processed", row.processed_path)]:
            path = managed_file(kind, Path(stored).name)
            if Path(stored).resolve() != path.resolve():
                raise HTTPException(409, "Image is outside managed storage. Nothing deleted.")
            if path.exists() and path.resolve() not in shared:
                # Stage beside the file so permission errors or a failed commit can be rolled back.
                temp = path.with_name(uuid.uuid4().hex + ".pending")
                path.rename(temp)
                staged.append((path, temp))
        db.delete(row)
        db.commit()
    except (HTTPException, SQLAlchemyError, OSError) as exc:
        db.rollback()
        for path, temp in reversed(staged):
            temp.rename(path)
        if isinstance(exc, HTTPException):
            raise
        logging.exception("Could not remove analysis %s", analysis_id)
        raise HTTPException(500, "Unable to remove the analysis. Check storage permissions.") from exc

    pending = False
    for _, temp in staged:
        try:
            temp.unlink()
        except OSError:
            logging.exception("Staged image cleanup failed for %s", temp)
            pending = True
    return {"id": analysis_id, "cleanup_pending": pending}


@router.get("/files/{kind}/{filename}")
def serve_sky_image(kind: str, filename: str):
    target = managed_file(kind, filename)
    if not target.is_file():
        raise HTTPException(404, "Image file not found.")
    return FileResponse(str(target))
