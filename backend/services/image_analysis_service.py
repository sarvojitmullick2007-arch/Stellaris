"""OpenCV night-sky photograph analysis pipeline.

Documented method:
1. Validate format (JPG, JPEG, PNG, WebP) and decode with OpenCV (reject corrupted payloads).
2. Resize proportionally so width <= 1024px for consistent processing speed.
3. Compute global brightness (mean luminance on 0-255 & %), RMS contrast, and Laplacian variance sharpness.
4. Detect bright isolated point candidates via grayscale morphological top-hat (kernel 7x7) +
   adaptive threshold (mean + 3.5*std) — explicitly reported as uncalibrated bright-point candidates,
   NOT verified astrometric star detections.
5. Estimate cloud-like coverage percentage using spatial low-frequency luminance + HSV saturation
   filtering (identifying diffuse bright patches above adaptive sky-background floor with low-to-moderate
   saturation, excluding sharp point sources) and generate a visual diagnostic overlay image.
"""

from datetime import datetime, timezone
from pathlib import Path
from io import BytesIO
from PIL import Image
from typing import Optional
import uuid
import cv2
import numpy as np
from sqlalchemy.orm import Session

from backend.config import PROCESSED_DIR, UPLOADS_DIR
from backend.models import SkyImageAnalysis
from backend.schemas import SkyAnalysisOut
from backend.utils.validators import ensure_utc

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_WIDTH = 1024
CONFIRMED_SKY = "Night-sky input:"

STANDARD_CAVEATS = [
    "Smartphone night-sky photos vary strongly with ISO, shutter speed, white balance, and JPEG compression.",
    "Only a bright pixel mask. Screenshots, buildings, skyglow and twilight can all resemble clouds.",
    "Bright-point candidates reflect local intensity peaks (stars, hot pixels, aircraft, or distant lights) and are not astrometrically verified.",
]


def _serialize_analysis(row: SkyImageAnalysis) -> SkyAnalysisOut:
    orig_name = Path(row.original_path).name
    proc_name = Path(row.processed_path).name
    return SkyAnalysisOut(
        id=row.id,
        filename=row.filename,
        original_url=f"/api/sky/files/original/{orig_name}",
        processed_url=f"/api/sky/files/processed/{proc_name}",
        location=row.location,
        image_width=row.image_width,
        image_height=row.image_height,
        mean_brightness=row.mean_brightness,
        brightness_pct=row.brightness_pct,
        rms_contrast=row.rms_contrast,
        laplacian_sharpness=row.laplacian_sharpness,
        estimated_cloud_cover_pct=row.estimated_cloud_cover_pct,
        cloud_method=row.cloud_method,
        bright_point_candidates=row.bright_point_candidates,
        analysis_status=row.analysis_status,
        notes=row.notes,
        saved_to_history=row.saved_to_history,
        analyzed_at=ensure_utc(row.analyzed_at),
        caveats=STANDARD_CAVEATS,
    )


def analyze_sky_image(
    db: Session,
    file_bytes: bytes,
    original_filename: str,
    location: Optional[str] = None,
    notes: Optional[str] = None,
    save_to_history: bool = True,
    night_sky: bool = False,
) -> SkyAnalysisOut:
    """Validate, process with OpenCV, save images, and store metrics in SQLite."""
    ext = Path(original_filename or "sky.jpg").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(f"Unsupported image format '{ext}'. Allowed formats: JPG, JPEG, PNG, WebP.")

    if not file_bytes:
        raise ValueError("Uploaded file is empty or too small to be a valid image.")

    formats = {".jpg": "JPEG", ".jpeg": "JPEG", ".png": "PNG", ".webp": "WEBP"}
    try:
        with Image.open(BytesIO(file_bytes)) as image:
            if image.format != formats[ext] or getattr(image, "is_animated", False):
                raise ValueError("Choose a still JPG, PNG or WebP matching its extension.")
            if image.width * image.height > 24_000_000 or min(image.size) < 32:
                raise ValueError("Choose an image of at least 32 pixels per side and at most 24 megapixels.")
            image.verify()
    except (Image.DecompressionBombError, OSError, SyntaxError) as exc:
        raise ValueError("Cannot read this image. Check its format, dimensions and file integrity.") from exc

    arr = np.frombuffer(file_bytes, dtype=np.uint8)
    try:
        bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    except cv2.error as exc:
        raise ValueError("Could not decode the image. Check the file format.") from exc
    if bgr is None or bgr.size == 0:
        raise ValueError("Could not decode image data. The file may be corrupted or not a valid image.")

    h, w = bgr.shape[:2]
    if max(w, h) > MAX_WIDTH:
        scale = MAX_WIDTH / max(w, h)
        bgr = cv2.resize(bgr, (max(1, int(w * scale)), max(1, int(h * scale))), interpolation=cv2.INTER_AREA)
        h, w = bgr.shape[:2]

    # Luminance & quality metrics
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    gray_f = gray.astype(np.float32)
    mean_brightness = float(np.mean(gray_f))
    brightness_pct = round((mean_brightness / 255.0) * 100.0, 2)
    rms_contrast = round(float(np.std(gray_f)), 2)
    laplacian_sharpness = round(float(cv2.Laplacian(gray, cv2.CV_64F).var()), 2)

    # Bright-point candidates via morphological top-hat (isolates point-like peaks over smooth sky)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    tophat = cv2.morphologyEx(gray, cv2.MORPH_TOPHAT, kernel)
    th_mean = float(np.mean(tophat))
    th_std = float(np.std(tophat))
    point_thresh = max(18.0, th_mean + 3.5 * th_std)
    _, point_mask = cv2.threshold(tophat, point_thresh, 255, cv2.THRESH_BINARY)
    num_labels, _, stats, centroids = cv2.connectedComponentsWithStats(point_mask)

    valid_points = []
    for idx in range(1, num_labels):
        area = int(stats[idx, cv2.CC_STAT_AREA])
        if 1 <= area <= 45:
            cx, cy = int(centroids[idx][0]), int(centroids[idx][1])
            valid_points.append((cx, cy))

    # Cloud-like region segmentation (low-frequency background luminance + saturation gate)
    blurred_bg = cv2.GaussianBlur(gray_f, (31, 31), 0)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    saturation = hsv[:, :, 1].astype(np.float32)

    # Estimate dark-sky baseline from lower 25th percentile of blurred sky luminance
    sky_floor = float(np.percentile(blurred_bg, 25))
    # Diffuse cloud patches exceed sky floor significantly and are relatively low-saturation (grey/white/amber haze)
    cloud_delta = max(18.0, 0.25 * (255.0 - sky_floor))
    cloud_mask = ((blurred_bg > (sky_floor + cloud_delta)) & (blurred_bg > 42.0) & (saturation < 140.0)).astype(np.uint8) * 255

    # Morphological cleanup to remove isolated noise
    clean_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))
    cloud_mask = cv2.morphologyEx(cloud_mask, cv2.MORPH_OPEN, clean_kernel)
    cloud_mask = cv2.morphologyEx(cloud_mask, cv2.MORPH_CLOSE, clean_kernel)

    # Conservative rejection only. Neither low brightness nor a smooth frame proves sky content.
    edges = cv2.Canny(gray, 70, 160)
    lines = cv2.HoughLinesP(edges, 1, np.pi / 180, threshold=50,
                            minLineLength=max(50, min(h, w) * .32), maxLineGap=3)
    straight = sum(abs(x1 - x2) <= 2 or abs(y1 - y2) <= 2
                   for x1, y1, x2, y2 in (lines.reshape(-1, 4) if lines is not None else []))
    unsuitable = brightness_pct > 55 or rms_contrast < 2 or straight >= 4 or np.mean(edges > 0) > .13
    if unsuitable:
        cloud_mask.fill(0)
    cloud_pixels = int(np.count_nonzero(cloud_mask))
    total_pixels = int(h * w)
    estimated_cloud_cover_pct = None if unsuitable else round((cloud_pixels / max(total_pixels, 1)) * 100.0, 2)

    # Build processed diagnostic visualization
    overlay = bgr.copy()
    cloud_tint = np.zeros_like(bgr)
    cloud_tint[:, :] = (212, 182, 6)  # Subtle cyan-amber BGR tint for cloud-like patches
    mask_bool = cloud_mask > 0
    if np.any(mask_bool):
        overlay[mask_bool] = cv2.addWeighted(bgr, 0.68, cloud_tint, 0.32, 0)[mask_bool]
        contours, _ = cv2.findContours(cloud_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        cv2.drawContours(overlay, contours, -1, (245, 200, 70), 1)

    for cx, cy in valid_points[:250]:
        cv2.circle(overlay, (cx, cy), 5, (255, 220, 120), 1, lineType=cv2.LINE_AA)

    token = uuid.uuid4().hex[:12]
    safe_ext = ".png" if ext == ".png" else ".jpg"
    orig_file = UPLOADS_DIR / f"orig_{token}{safe_ext}"
    proc_file = PROCESSED_DIR / f"proc_{token}.jpg"

    # Use cv2.imencode + Path.write_bytes instead of cv2.imwrite so Unicode paths (e.g. Windows OneDrive) always succeed
    ok_orig, buf_orig = cv2.imencode(safe_ext, bgr)
    if not ok_orig:
        raise ValueError("Failed to encode normalized original image.")

    ok_proc, buf_proc = cv2.imencode(".jpg", overlay, [cv2.IMWRITE_JPEG_QUALITY, 90])
    if not ok_proc:
        raise ValueError("Failed to encode processed overlay image.")

    row = SkyImageAnalysis(
        filename=Path(original_filename).name[:255],
        original_path=str(orig_file),
        processed_path=str(proc_file),
        location=location.strip() if location else None,
        image_width=w,
        image_height=h,
        mean_brightness=round(mean_brightness, 2),
        brightness_pct=brightness_pct,
        rms_contrast=rms_contrast,
        laplacian_sharpness=laplacian_sharpness,
        estimated_cloud_cover_pct=estimated_cloud_cover_pct,
        cloud_method=("Unsuitable for sky estimation. Check exposure, contrast and framing." if unsuitable
                      else (CONFIRMED_SKY + " " if night_sky else "Unverified input: ")
                      + "bright diffuse pixel fraction only. Not a measured cloud percentage."),
        bright_point_candidates=len(valid_points),
        analysis_status="uncertain" if unsuitable else "completed",
        notes=notes.strip() if notes else None,
        saved_to_history=save_to_history,
        analyzed_at=datetime.now(timezone.utc),
    )
    try:
        orig_file.write_bytes(buf_orig.tobytes())
        proc_file.write_bytes(buf_proc.tobytes())
        db.add(row)
        db.commit()
    except Exception:
        db.rollback()
        orig_file.unlink(missing_ok=True)
        proc_file.unlink(missing_ok=True)
        raise
    db.refresh(row)
    return _serialize_analysis(row)


def get_sky_history(db: Session, limit: int = 50, saved_only: bool = False, offset: int = 0) -> list[SkyAnalysisOut]:
    query = db.query(SkyImageAnalysis)
    if saved_only:
        query = query.filter(SkyImageAnalysis.saved_to_history.is_(True))
    rows = query.order_by(SkyImageAnalysis.analyzed_at.desc()).offset(offset).limit(limit).all()
    return [_serialize_analysis(r) for r in rows]
