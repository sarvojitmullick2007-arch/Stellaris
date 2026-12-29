"""Local TensorFlow Lite inference for the STELLARIS classifier."""

import json
from pathlib import Path
from threading import Lock
from typing import Any

import numpy as np

from backend.prediction_schemas import PredictionLabel, PredictionRequest, PredictionResponse

LABELS: tuple[PredictionLabel, ...] = ("Poor", "Moderate", "Good")
FEATURE_SETS = (("cloudcover", "visibility", "humidity"),
                ("cloudcover", "visibility", "humidity", "pm25"))


def create_interpreter(model_path: Path) -> Any:
    """Create a LiteRT interpreter, falling back to TensorFlow if installed.

    Args:
        model_path: Path to the exported TFLite model.

    Returns:
        An unallocated TFLite-compatible interpreter.
    """
    try:
        from ai_edge_litert.interpreter import Interpreter
    except ImportError:
        import tensorflow as tf

        Interpreter = tf.lite.Interpreter
    return Interpreter(model_path=str(model_path), num_threads=2)


class TFLitePredictor:
    """Run the exported classifier using its training-time scaling metadata."""

    def __init__(self, model_path: Path, metadata_path: Path) -> None:
        """Load the model and its scaler.

        Args:
            model_path: Path to the absolute-label TFLite model.
            metadata_path: Path to the corresponding training metadata JSON.

        Raises:
            ValueError: If metadata or tensor shapes do not match the classifier.
            OSError: If the exported files cannot be read.
        """
        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        self.features = tuple(metadata["features"])
        if self.features not in FEATURE_SETS or tuple(metadata["classes"]) != LABELS:
            raise ValueError("Unexpected classifier features or classes")
        if metadata.get("labels", {}).get("mode") != "absolute":
            raise ValueError("Expected absolute-label classifier metadata")
        self.mean = np.asarray(metadata["scaler_mean"], dtype=np.float64)
        self.std = np.asarray(metadata["scaler_std"], dtype=np.float64)
        if (self.mean.shape != (len(self.features),) or self.std.shape != self.mean.shape
                or not np.isfinite(self.mean).all() or not np.isfinite(self.std).all()
                or np.any(self.std <= 0)):
            raise ValueError("Invalid classifier scaler")
        if not model_path.is_file():
            raise FileNotFoundError(model_path)
        self.interpreter = create_interpreter(model_path)
        self.interpreter.allocate_tensors()
        self.input = self.interpreter.get_input_details()[0]
        self.output = self.interpreter.get_output_details()[0]
        if (tuple(self.input["shape"]) != (1, len(self.features))
                or tuple(self.output["shape"]) != (1, len(LABELS))
                or self.input["dtype"] != np.float32 or self.output["dtype"] != np.float32):
            raise ValueError("Unexpected classifier tensor shape or type")
        self.lock = Lock()

    def predict(self, payload: PredictionRequest) -> PredictionResponse:
        """Classify one reading using the exported scaler.

        Args:
            payload: Validated weather features.

        Returns:
            The predicted label and probabilities.

        Raises:
            ValueError: If a feature required by the model is missing.
        """
        values = [getattr(payload, feature) for feature in self.features]
        if any(value is None for value in values):
            raise ValueError("pm25 is required by this model")
        scaled = ((np.asarray(values, dtype=np.float64) - self.mean) / self.std).astype(np.float32)
        with self.lock:
            self.interpreter.set_tensor(self.input["index"], scaled.reshape(1, -1))
            self.interpreter.invoke()
            probabilities = self.interpreter.get_tensor(self.output["index"])[0].copy()
        total = float(np.sum(probabilities, dtype=np.float64))
        if not np.isfinite(probabilities).all() or np.any(probabilities < 0) or total <= 0:
            raise RuntimeError("Classifier produced invalid probabilities")
        # Quantized softmax outputs can sum to slightly less than one.
        probabilities = probabilities / total
        scores = {label: float(p) for label, p in zip(LABELS, probabilities)}
        label = max(scores, key=scores.get)
        atypical = [name for name, value in zip(self.features, scaled) if abs(value) > 3]
        return PredictionResponse(predicted_label=label, confidence=scores[label],
                                  probabilities=scores, atypical_features=atypical)
