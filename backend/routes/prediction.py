"""Observing-quality prediction endpoint."""

import logging

from fastapi import APIRouter, HTTPException, Request

from backend.prediction_schemas import PredictionRequest, PredictionResponse
from backend.services.prediction_service import TFLitePredictor

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1", tags=["Predictions"])


@router.post("/predict", response_model=PredictionResponse)
def predict_observing_quality(payload: PredictionRequest, request: Request) -> PredictionResponse:
    """Predict observing quality from the supplied daily weather features.

    Args:
        payload: Validated weather features.
        request: FastAPI request containing the startup-loaded predictor.

    Returns:
        The predicted label, confidence, and per-class probabilities.

    Raises:
        HTTPException: If the model is unavailable or a required feature is missing.
    """
    predictor: TFLitePredictor | None = getattr(request.app.state, "predictor", None)
    if predictor is None:
        raise HTTPException(status_code=503, detail={
            "code": "model_unavailable", "message": "Prediction model is unavailable."})
    if "pm25" in predictor.features and payload.pm25 is None:
        raise HTTPException(status_code=422, detail={
            "code": "missing_feature", "message": "pm25 is required by this model."})
    try:
        return predictor.predict(payload)
    except Exception:
        logger.warning("Prediction inference failed")
        raise HTTPException(status_code=503, detail={
            "code": "model_unavailable", "message": "Prediction model is unavailable."}) from None
