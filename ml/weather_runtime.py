"""Shared LiteRT inference and feature contract. No training dependencies."""

import hashlib
import json
from datetime import timedelta
from math import cos, pi, sin
from pathlib import Path
from threading import Lock

import numpy as np

from ml.stellaris_forecast import FIELDS, MODELS_DIR, clip_weather, features

BASE_FEATURES = [
    f"{prefix}_{key}" for prefix in ("last", "mean7") for key in FIELDS
] + ["day_sin", "day_cos"]
EXPANDED = BASE_FEATURES + ["month_sin", "month_cos"]


def make_features(history, day, expanded=False):
    history = np.asarray(history, dtype=np.float32)
    if (history.shape != (7, 3) or not np.isfinite(history).all()
        or np.any(history[:, 0] < 0) or np.any(history[:, 0] > 100)
        or np.any(history[:, 1] < 0)
        or np.any(history[:, 2] < 0) or np.any(history[:, 2] > 100)):
        raise ValueError("Need seven finite, physically valid daily weather triples")
    x = features(history, day)
    if expanded:
        phase = 2 * pi * day.month / 12
        x = np.array([*x, sin(phase), cos(phase)], dtype=np.float32)
    return x


def relative_score(x):
    x = np.asarray(x, dtype=np.float32)
    return 0.7 * (1 - np.clip(x[..., 0] / 100, 0, 1)) + 0.3 * np.clip(
        x[..., 1] / 8, 0, 1
    )


def scalers(meta, prefix, n):
    mu, sd = (np.asarray(meta[prefix + k], dtype=np.float32) for k in ("_mean", "_std"))
    if (
        mu.shape != (n,)
        or sd.shape != (n,)
        or not np.isfinite([mu, sd]).all()
        or np.any(sd <= 0)
    ):
        raise ValueError("Invalid scaler " + prefix)
    return mu, sd


def tensor_spec(t):
    scale, zero = t["quantization"]
    return {
        "shape": t["shape"].tolist(),
        "dtype": np.dtype(t["dtype"]).name,
        "scale": float(scale),
        "zero_point": int(zero),
    }


class Lite:
    def __init__(self, path, width):
        try:
            from ai_edge_litert.interpreter import Interpreter
        except ImportError:
            import tensorflow as tf

            Interpreter = tf.lite.Interpreter
        self.runner = Interpreter(model_path=str(path), num_threads=1)
        self.runner.allocate_tensors()
        (self.input,) = self.runner.get_input_details()
        (self.output,) = self.runner.get_output_details()
        self.lock = Lock()
        for t, n in ((self.input, width), (self.output, 3)):
            if list(t["shape"]) != [1, n] or t["dtype"] not in (np.float32, np.int8):
                raise ValueError("Unexpected model tensor")
            if t["dtype"] == np.int8 and not 0 < t["quantization"][0] < np.inf:
                raise ValueError("Missing quantization scale")

    def encode(self, x):
        """Return the actual tensor and masks for values outside its INT8 range."""
        x = np.asarray(x, np.float32)
        if (
            x.ndim != 2
            or x.shape[1] != self.input["shape"][1]
            or not np.isfinite(x).all()
        ):
            raise ValueError("Invalid standardized features")
        if self.input["dtype"] == np.int8:
            scale, z = self.input["quantization"]
            q = np.rint(x / scale) + z
            return np.clip(q, -128, 127).astype(np.int8), (q < -128) | (q > 127)
        return x, np.zeros(x.shape, dtype=bool)

    def invoke_encoded(self, x):
        x = np.asarray(x)
        if (x.ndim != 2 or x.shape[1] != self.input["shape"][1]
                or x.dtype != self.input["dtype"] or not len(x)
                or not np.isfinite(x).all()):
            raise ValueError("Invalid encoded tensor")
        rows = []
        with self.lock:
            for row in x:
                self.runner.set_tensor(self.input["index"], row[None, :])
                self.runner.invoke()
                rows.append(self.runner.get_tensor(self.output["index"])[0].copy())
        return np.asarray(rows, dtype=self.output["dtype"])

    def __call__(self, x):
        encoded, _ = self.encode(x)
        out = self.invoke_encoded(encoded).astype(np.float32)
        if self.output["dtype"] == np.int8:
            scale, z = self.output["quantization"]
            out = (out - z) * scale
        if not np.isfinite(out).all():
            raise ValueError("Non-finite inference output")
        return out


def fingerprint(model, metadata):
    return hashlib.sha256(
        model.read_bytes() + metadata.read_text(encoding="utf-8").encode()
    ).hexdigest()


class WeatherRunner:
    def __init__(self, root=MODELS_DIR, calibration=None):
        model = Path(root) / "stellaris_forecast.tflite"
        metadata = model.with_name("stellaris_forecast_metadata.json")
        self.meta = m = json.loads(metadata.read_text())
        if (
            m["features"] not in (BASE_FEATURES, EXPANDED)
            or m["fields"] != FIELDS
            or m["window_days"] != 7
        ):
            raise ValueError("Unexpected forecast contract")
        self.expanded = m["features"] == EXPANDED
        self.mean, self.std = scalers(m, "x", len(m["features"]))
        scalers(m, "y", 3)
        self.net = Lite(model, len(self.mean))
        if self.expanded:
            for key, tensor in (("input", self.net.input), ("output", self.net.output)):
                if tensor_spec(tensor) != m[key] or m[key]["dtype"] != "int8":
                    raise ValueError("INT8 tensor metadata mismatch: " + key)
            if m["bytes"] != model.stat().st_size:
                raise ValueError("Model byte count mismatch")
            ops = [op["op_name"] for op in self.net.runner._get_ops_details()
                   if op["op_name"] != "DELEGATE"]
            if ops != m["operators"] or set(ops) != {"FULLY_CONNECTED"}:
                raise ValueError("Unexpected expanded model operator set")
        self.fingerprint = fingerprint(model, metadata)
        self.margins = {}
        if calibration:
            data = json.loads(Path(calibration).read_text())
            if data["fingerprint"] != self.fingerprint or data["nominal"] != 0.9:
                raise ValueError("Calibration belongs to a different forecast")
            for horizon in ("1", "2"):
                margin = np.asarray(data["margins"][horizon], float)
                if (
                    margin.shape != (3,)
                    or not np.isfinite(margin).all()
                    or np.any(margin < 0)
                ):
                    raise ValueError("Invalid calibration")
                self.margins[horizon] = margin

    def predict(self, x):
        scaled = (np.asarray(x, dtype=np.float32) - self.mean) / self.std
        return clip_weather(self.net(scaled) * self.meta["y_std"] + self.meta["y_mean"])

    def forecast(self, history, last_day):
        history = list(history)
        if len(history) != 7:
            raise ValueError("Exactly seven consecutive daily observations required")
        upstream_warning = False
        for step in (1, 2):
            target = last_day + timedelta(days=step)
            x = make_features(history[-7:], target, self.expanded)
            z = (x - self.mean) / self.std
            encoded, saturated = self.net.encode(z[None, :])
            prediction = self.predict(x[None, :])[0]
            history.append(prediction)
            clipped_features = [k for k, v in zip(self.meta["features"], saturated[0]) if v]
            current_warning = bool(np.any(np.abs(z) > 3) or clipped_features)
            margin = self.margins.get(str(step))
            yield {
                "date": target.isoformat(),
                "horizon": step,
                "weather": dict(zip(FIELDS, prediction.tolist())),
                "lower": dict(zip(FIELDS, clip_weather(prediction - margin).tolist()))
                if margin is not None
                else None,
                "upper": dict(zip(FIELDS, clip_weather(prediction + margin).tolist()))
                if margin is not None
                else None,
                "feature_z_scores": dict(zip(self.meta["features"], z.tolist())),
                "ood_warning": bool(np.any(np.abs(z) > 3)),
                "quantization_clipped_features": clipped_features,
                "upstream_warning": upstream_warning,
                "interval_caution": bool(current_warning or upstream_warning),
                "encoded_input": encoded[0].tolist(),
                "ood_features": [
                    k for k, v in zip(self.meta["features"], z) if abs(v) > 3
                ],
            }
            upstream_warning = upstream_warning or current_warning
