"""Integration tests for the startup-loaded TFLite prediction endpoint."""

import json
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

import backend.main as main
from backend.services import prediction_service


@pytest.fixture
def no_database(monkeypatch: pytest.MonkeyPatch) -> None:
    """Keep prediction tests independent of the application's database."""
    monkeypatch.setattr(main, "init_db", lambda: None)


def test_prediction_with_exported_model(no_database: None) -> None:
    """The bundled model returns all class probabilities."""
    with TestClient(main.app) as client:
        response = client.post("/api/v1/predict", json={
            "cloudcover": 35, "visibility": 4, "humidity": 70})
    assert response.status_code == 200
    body = response.json()
    assert body["predicted_label"] in {"Poor", "Moderate", "Good"}
    assert set(body["probabilities"]) == {"Poor", "Moderate", "Good"}
    assert sum(body["probabilities"].values()) == pytest.approx(1, abs=1e-5)
    assert body["confidence"] == max(body["probabilities"].values())
    assert body["atypical_features"] == []


def test_unusual_visibility_is_flagged(no_database: None) -> None:
    with TestClient(main.app) as client:
        response = client.post("/api/v1/predict", json={
            "cloudcover": 35, "visibility": 14, "humidity": 70})
    assert response.status_code == 200
    assert response.json()["atypical_features"] == ["visibility"]


def test_missing_model_returns_503(no_database: None, monkeypatch: pytest.MonkeyPatch,
                                   tmp_path: Path) -> None:
    """A missing model does not prevent application startup."""
    monkeypatch.setattr(main, "MODEL_PATH", tmp_path / "missing.tflite")
    with TestClient(main.app) as client:
        response = client.post("/api/v1/predict", json={
            "cloudcover": 35, "visibility": 4, "humidity": 70})
    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "model_unavailable"


def test_invalid_features_return_422(no_database: None) -> None:
    """Invalid weather values are rejected by the request schema."""
    with TestClient(main.app) as client:
        response = client.post("/api/v1/predict", json={
            "cloudcover": 101, "visibility": 4, "humidity": 70})
    assert response.status_code == 422


def test_four_feature_model_uses_exported_scaler(no_database: None, monkeypatch: pytest.MonkeyPatch,
                                                 tmp_path: Path) -> None:
    """A four-feature export requires PM2.5 and uses its recorded scaling."""

    class FakeInterpreter:
        """Capture input tensors for a deterministic model fixture."""

        def allocate_tensors(self) -> None:
            """Allocate fixture tensors."""

        def get_input_details(self) -> list[dict]:
            """Return the input tensor description."""
            return [{"index": 0, "shape": (1, 4), "dtype": np.float32}]

        def get_output_details(self) -> list[dict]:
            """Return the output tensor description."""
            return [{"index": 1, "shape": (1, 3), "dtype": np.float32}]

        def set_tensor(self, index: int, value: np.ndarray) -> None:
            """Capture the scaled input."""
            self.value = value.copy()

        def invoke(self) -> None:
            """Run the fixture interpreter."""

        def get_tensor(self, index: int) -> np.ndarray:
            """Return fixed class probabilities."""
            return np.array([[0.2, 0.3, 0.5]], dtype=np.float32)

    interpreter = FakeInterpreter()
    model = tmp_path / "model.tflite"
    model.touch()
    metadata = tmp_path / "metadata.json"
    metadata.write_text(json.dumps({
        "features": ["cloudcover", "visibility", "humidity", "pm25"],
        "classes": ["Poor", "Moderate", "Good"], "labels": {"mode": "absolute"},
        "scaler_mean": [10, 2, 50, 20], "scaler_std": [5, 2, 10, 4],
    }), encoding="utf-8")
    monkeypatch.setattr(prediction_service, "create_interpreter", lambda _: interpreter)
    monkeypatch.setattr(main, "MODEL_PATH", model)
    monkeypatch.setattr(main, "MODEL_METADATA_PATH", metadata)
    with TestClient(main.app) as client:
        payload = {"cloudcover": 20, "visibility": 6, "humidity": 70}
        assert client.post("/api/v1/predict", json=payload).status_code == 422
        response = client.post("/api/v1/predict", json={**payload, "pm25": 28})
    assert response.status_code == 200
    assert response.json()["predicted_label"] == "Good"
    np.testing.assert_allclose(interpreter.value, [[2, 2, 2, 2]])
