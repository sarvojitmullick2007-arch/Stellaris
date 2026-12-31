"""STELLARIS FastAPI application entry point."""

from contextlib import asynccontextmanager
import logging
import asyncio
from datetime import datetime, timezone
from pathlib import Path
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from backend.config import PROJECT_ROOT, get_settings
from backend.database import SessionLocal
from backend.database import init_db
from backend.routes import (
    air_quality,
    astronomy,
    auth,
    devices,
    observations,
    prediction,
    reports,
    sensors,
    settings as settings_route,
    sky_analysis,
)
from backend.utils.ws_manager import ws_manager
from backend.services.prediction_service import TFLitePredictor
from backend.services.sensor_service import create_simulated_tsl2591_sample, hardware_connection
from backend.schemas import SensorReadingOut
from backend.utils.validators import ensure_utc

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)

app_config = get_settings()
logger = logging.getLogger(__name__)
MODEL_PATH = PROJECT_ROOT / "ml" / "models" / "stellaris_model.tflite"
MODEL_METADATA_PATH = PROJECT_ROOT / "ml" / "models" / "stellaris_model_metadata.json"


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    app.state.predictor = None
    try:
        app.state.predictor = await run_in_threadpool(TFLitePredictor, MODEL_PATH, MODEL_METADATA_PATH)
    except Exception:
        logger.warning("Prediction model unavailable at startup")
    sampler_task = asyncio.create_task(_run_hardware_gated_tsl2591_demo())
    try:
        yield
    finally:
        sampler_task.cancel()
        try:
            await sampler_task
        except asyncio.CancelledError:
            pass
        app.state.predictor = None


async def _run_hardware_gated_tsl2591_demo():
    """Automatic demo generation is disabled. Simulation is requested explicitly."""
    while True:
        await asyncio.sleep(3600)


app = FastAPI(
    title="STELLARIS API",
    description="AQI-Integrated Intelligent Astronomical Observation System",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=app_config.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(sensors.router)
app.include_router(air_quality.router)
app.include_router(sky_analysis.router)
app.include_router(astronomy.router)
app.include_router(observations.router)
app.include_router(prediction.router)
app.include_router(reports.router)
app.include_router(devices.router)
app.include_router(settings_route.router)


@app.get("/api/health", tags=["Health"])
def health_check():
    return {"status": "ok", "service": "STELLARIS"}


@app.websocket("/ws/live")
async def websocket_live_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)


# Serve built frontend SPA when available (frontend/dist)
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"
if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend_assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith(("api/", "ws/", "docs", "openapi.json", "redoc")):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = FRONTEND_DIST / Path(full_path)
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
