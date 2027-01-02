"""Chronological, isolated candidate. Export only into a new directory."""

import json
import os
from pathlib import Path

import numpy as np
from sklearn.preprocessing import StandardScaler

from ml.stellaris_forecast import FIELDS, clip_weather
from ml.weather_runtime import EXPANDED, Lite, WeatherRunner, make_features, tensor_spec


def aligned_header(binary, symbol):
    lines = [
        ", ".join(f"0x{b:02x}" for b in binary[i : i + 12])
        for i in range(0, len(binary), 12)
    ]
    return (
        "#pragma once\n"
        + f"alignas(16) const unsigned char {symbol}[] = {{\n"
        + ",\n".join(lines)
        + f"\n}};\nconst unsigned int {symbol}_len = sizeof({symbol});\n"
    )


def train_candidate(data, out, hashes, epochs=80):
    # Thread limits keep training practical on small CPU machines.
    os.environ.setdefault("TF_NUM_INTRAOP_THREADS", "2")
    os.environ.setdefault("TF_NUM_INTEROP_THREADS", "1")
    import tensorflow as tf

    tf.keras.utils.set_random_seed(42)
    tf.config.experimental.enable_op_determinism()
    _, y, days, hist, a, b = data
    # Reserve the later validation block for empirical interval calibration.
    tune_end = a + (b - a) // 2
    x = np.stack([make_features(h, d, True) for h, d in zip(hist, days)])
    sx = StandardScaler().fit(x[:a])
    sy = StandardScaler().fit(y[:a])
    xs, ys = sx.transform(x[:tune_end]), sy.transform(y[:tune_end])
    model = tf.keras.Sequential(
        [
            tf.keras.Input(shape=(len(EXPANDED),)),
            tf.keras.layers.Dense(16, activation="relu"),
            tf.keras.layers.Dense(8, activation="relu"),
            tf.keras.layers.Dense(3),
        ]
    )
    model.compile(optimizer="adam", loss="mse")
    # No random split, shuffle or test-set early stopping.
    best = float("inf")
    weights = None
    for epoch in range(epochs):
        for start in range(0, a, 32):
            stop = min(start + 32, a)
            model.train_on_batch(xs[start:stop], ys[start:stop])
        mse = float(np.mean((model(xs[a:], training=False).numpy() - ys[a:]) ** 2))
        if mse < best - 1e-5:
            best, weights, chosen = mse, model.get_weights(), epoch + 1
        elif weights is not None and epoch + 1 - chosen >= 10:
            break
    if weights is None:
        raise ValueError("No finite validation score")
    model.set_weights(weights)
    converter = tf.lite.TFLiteConverter.from_keras_model(model)
    converter.optimizations = [tf.lite.Optimize.DEFAULT]

    def representative():
        for i in np.linspace(0, a - 1, min(256, a), dtype=int):
            yield [xs[i : i + 1].astype(np.float32)]

    converter.representative_dataset = representative
    converter.target_spec.supported_ops = [tf.lite.OpsSet.TFLITE_BUILTINS_INT8]
    converter.inference_input_type = tf.int8
    converter.inference_output_type = tf.int8
    binary = converter.convert()
    root = Path(out)
    root.mkdir(parents=True, exist_ok=False)
    path = root / "stellaris_forecast.tflite"
    path.write_bytes(binary)
    net = Lite(path, len(EXPANDED))
    if any(t["dtype"] != np.int8 for t in (net.input, net.output)):
        raise ValueError("Expected full INT8")
    ops = [
        op["op_name"]
        for op in net.runner._get_ops_details()
        if op["op_name"] != "DELEGATE"
    ]
    if set(ops) != {"FULLY_CONNECTED"}:
        raise ValueError(f"Unexpected ESP32 operator set {ops}")
    info = {
        "fields": FIELDS,
        "features": EXPANDED,
        "window_days": 7,
        "hidden_units": [16, 8],
        "x_mean": sx.mean_.tolist(),
        "x_std": sx.scale_.tolist(),
        "y_mean": sy.mean_.tolist(),
        "y_std": sy.scale_.tolist(),
        "input": tensor_spec(net.input),
        "output": tensor_spec(net.output),
        "operators": ops,
        "seed": 42,
        "bytes": len(binary),
        "epochs_run": epoch + 1,
        "selected_epoch": chosen,
        "source_sha256": hashes,
        "split_sizes": [a, b - a, len(x) - b],
        "train_end": str(days[a - 1]),
        "tuning_end": str(days[tune_end - 1]),
        "test_start": str(days[b]),
        "test_end": str(days[-1]),
        "tensorflow": tf.__version__,
    }
    path.with_name("stellaris_forecast_metadata.json").write_text(
        json.dumps(info, indent=2)
    )
    (root / "forecast_model_data.h").write_text(
        aligned_header(binary, "stellaris_forecast_model")
    )

    def float_predict(batch):
        return clip_weather(
            sy.inverse_transform(model(sx.transform(batch), training=False).numpy())
        )

    return WeatherRunner(root), float_predict
