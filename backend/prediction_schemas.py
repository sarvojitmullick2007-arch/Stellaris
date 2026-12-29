"""Request and response models for observing-quality inference."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

PredictionLabel = Literal["Poor", "Moderate", "Good"]


class PredictionRequest(BaseModel):
    """Weather features in the units used during training."""

    model_config = ConfigDict(extra="forbid", strict=True)

    cloudcover: float = Field(ge=0, le=100, allow_inf_nan=False, description="Percent")
    visibility: float = Field(ge=0, allow_inf_nan=False, description="Kilometres")
    humidity: float = Field(ge=0, le=100, allow_inf_nan=False, description="Percent")
    pm25: float | None = Field(default=None, ge=0, allow_inf_nan=False,
                               description="Micrograms per cubic metre, required if used by the model")


class PredictionResponse(BaseModel):
    """Class probabilities and the most likely observing-quality label."""

    predicted_label: PredictionLabel
    confidence: float = Field(ge=0, le=1)
    probabilities: dict[PredictionLabel, float]
    atypical_features: list[str] = Field(default_factory=list, description=(
        "Features more than three training standard deviations from their mean. "
        "A screening heuristic, not an accuracy measure."
    ))
