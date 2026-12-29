"""Train or run a local, one-day-at-a-time STELLARIS weather forecaster."""

import argparse
import csv
import json
import math
import os
from datetime import date, timedelta
from pathlib import Path

import numpy as np

ML_DIR = Path(__file__).resolve().parent
ROOT = ML_DIR.parent
MODELS_DIR = ML_DIR / "models"
HEADERS_DIR = ROOT / "esp32" / "models"
MODEL = MODELS_DIR / "stellaris_forecast.tflite"
META = MODELS_DIR / "stellaris_forecast_metadata.json"
FIELDS = ["cloudcover", "visibility", "humidity"]
WINDOW = 7


def read_history(extra=None):
    paths = sorted((ROOT / "data").glob("*.csv"))
    if extra:
        paths.append(Path(extra))
    rows = {}
    for path in paths:
        with path.open(encoding="utf-8-sig", newline="") as stream:
            for row in csv.DictReader(stream):
                try:
                    day = date.fromisoformat(row["datetime"][:10])
                    values = np.array([float(row[f]) for f in FIELDS], dtype=np.float32)
                except (KeyError, ValueError, TypeError):
                    continue
                if np.isfinite(values).all() and 0 <= values[0] <= 100 and values[1] >= 0 and 0 <= values[2] <= 100:
                    rows[day] = values
    return dict(sorted(rows.items()))


def calendar(day):
    angle = 2 * math.pi * (day.timetuple().tm_yday - 1) / 365.25
    return [math.sin(angle), math.cos(angle)]


def features(history, target):
    values = np.asarray(history[-WINDOW:], dtype=np.float32)
    return np.asarray([*values[-1], *values.mean(axis=0), *calendar(target)], dtype=np.float32)


def clip_weather(values):
    values = np.asarray(values, dtype=np.float32).copy()
    values[..., 0] = np.clip(values[..., 0], 0, 100)
    values[..., 1] = np.maximum(values[..., 1], 0)
    values[..., 2] = np.clip(values[..., 2], 0, 100)
    return values


def supervised(rows):
    xs, ys, days, histories = [], [], [], []
    for day, value in rows.items():
        previous = [day - timedelta(days=i) for i in range(WINDOW, 0, -1)]
        if all(d in rows for d in previous):
            history = np.asarray([rows[d] for d in previous])
            xs.append(features(history, day))
            ys.append(value)
            days.append(day)
            histories.append(history)
    if len(xs) < 100:
        raise ValueError("At least 100 complete consecutive daily examples are required.")
    return np.asarray(xs), np.asarray(ys), days, np.asarray(histories)


def lite_runner(model_path, metadata):
    import tensorflow as tf

    interpreter = tf.lite.Interpreter(model_path=str(model_path), num_threads=2)
    inp = interpreter.get_input_details()[0]
    shape = None

    def predict(raw):
        nonlocal shape
        raw = np.asarray(raw, dtype=np.float32)
        scaled = ((raw - np.asarray(metadata["x_mean"], dtype=np.float32)) /
                  np.asarray(metadata["x_std"], dtype=np.float32))
        if shape != scaled.shape:
            interpreter.resize_tensor_input(inp["index"], scaled.shape, strict=False)
            interpreter.allocate_tensors()
            shape = scaled.shape
        interpreter.set_tensor(inp["index"], scaled)
        interpreter.invoke()
        out = interpreter.get_tensor(interpreter.get_output_details()[0]["index"])
        return clip_weather(out * metadata["y_std"] + metadata["y_mean"])

    return predict


def mae(actual, predicted):
    return dict(zip(FIELDS, np.mean(np.abs(actual - predicted), axis=0).astype(float).tolist()))


def train():
    os.environ.setdefault("TF_NUM_INTRAOP_THREADS", "2")
    os.environ.setdefault("TF_NUM_INTEROP_THREADS", "2")
    import tensorflow as tf
    from sklearn.preprocessing import StandardScaler

    x, y, days, histories = supervised(read_history())
    n = len(x)
    a, b = int(n * 0.70), int(n * 0.85)
    sx, sy = StandardScaler().fit(x[:a]), StandardScaler().fit(y[:a])
    xs, ys = sx.transform(x).astype("float32"), sy.transform(y).astype("float32")
    tf.keras.utils.set_random_seed(42)
    model = tf.keras.Sequential([
        tf.keras.layers.Input(shape=(x.shape[1],)),
        tf.keras.layers.Dense(16, activation="relu"),
        tf.keras.layers.Dense(8, activation="relu"),
        tf.keras.layers.Dense(3),
    ])
    model.compile(optimizer="adam", loss="mse")
    history = model.fit(xs[:a], ys[:a], validation_data=(xs[a:b], ys[a:b]),
                        epochs=100, batch_size=32, verbose=0,
                        callbacks=[tf.keras.callbacks.EarlyStopping(
                            monitor="val_loss", patience=10, restore_best_weights=True)])
    converter = tf.lite.TFLiteConverter.from_keras_model(model)
    converter.optimizations = [tf.lite.Optimize.DEFAULT]

    def representative():
        for row in xs[np.linspace(0, a - 1, min(200, a), dtype=int)]:
            yield [row.reshape(1, -1)]

    converter.representative_dataset = representative
    converter.target_spec.supported_ops = [tf.lite.OpsSet.TFLITE_BUILTINS_INT8]
    converter.inference_input_type = tf.float32
    converter.inference_output_type = tf.float32
    binary = converter.convert()
    MODEL.write_bytes(binary)
    metadata = {"fields": FIELDS, "window_days": WINDOW,
                "features": ["last_cloudcover", "last_visibility", "last_humidity",
                             "mean7_cloudcover", "mean7_visibility", "mean7_humidity", "day_sin", "day_cos"],
                "x_mean": sx.mean_.tolist(), "x_std": sx.scale_.tolist(),
                "y_mean": sy.mean_.tolist(), "y_std": sy.scale_.tolist(),
                "epochs_run": len(history.history["loss"]), "split_sizes": [a, b-a, n-b],
                "test_start": days[b].isoformat(), "test_end": days[-1].isoformat()}
    predict = lite_runner(MODEL, metadata)
    predicted = predict(x[b:])
    # Seasonal climatology uses only training targets, with circular day-of-year weighting.
    phase = np.array([d.timetuple().tm_yday for d in days[:a]], dtype=float)

    def seasonal(target):
        distance = np.abs(phase - target.timetuple().tm_yday)
        distance = np.minimum(distance, 365.25 - distance)
        weights = np.exp(-0.5 * (distance / 30) ** 2)
        return np.average(y[:a], axis=0, weights=weights)

    one = {"model": mae(y[b:], predicted), "persistence": mae(y[b:], histories[b:, -1]),
           "seasonal": mae(y[b:], np.array([seasonal(d) for d in days[b:]]))}
    # Evaluate recursive day-two predictions only for consecutive target dates.
    origins = [i for i in range(b, n - 1) if days[i + 1] == days[i] + timedelta(days=1)]
    first = predict(x[origins])
    second_x = np.array([features([*histories[i][1:], p], days[i + 1]) for i, p in zip(origins, first)])
    second = predict(second_x)
    truth = y[np.array(origins) + 1]
    two = {"model": mae(truth, second), "persistence": mae(truth, histories[origins, -1]),
           "seasonal": mae(truth, np.array([seasonal(days[i+1]) for i in origins]))}
    metadata["test_mae"] = {"day1": one, "day2_recursive": two}
    META.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    rows = ["  " + ", ".join(f"0x{v:02x}" for v in binary[i:i+12]) + "," for i in range(0, len(binary), 12)]
    HEADERS_DIR.mkdir(parents=True, exist_ok=True)
    (HEADERS_DIR / "forecast_model_data.h").write_text(
        "#ifndef STELLARIS_FORECAST_DATA_H\n#define STELLARIS_FORECAST_DATA_H\n"
        "const unsigned char stellaris_forecast_model[] = {\n" + "\n".join(rows) +
        f"\n}};\nconst unsigned int stellaris_forecast_model_len = {len(binary)};\n#endif\n", encoding="utf-8")
    print(json.dumps(metadata, indent=2))
    print(f"Model size: {len(binary)} bytes")


def forecast(target, extra):
    metadata = json.loads(META.read_text(encoding="utf-8"))
    rows = read_history(extra)
    if not rows:
        raise ValueError("No valid daily weather observations found.")
    latest = max(rows)
    if target <= latest:
        raise ValueError("Target must be after the latest observation.")
    if (target - latest).days > 2:
        raise ValueError("History is too old for the validated two-day horizon. Supply recent observations.")
    days = [latest - timedelta(days=i) for i in range(WINDOW - 1, -1, -1)]
    if not all(d in rows for d in days):
        raise ValueError("The latest seven consecutive daily observations are required.")
    history = [rows[d] for d in days]
    predict = lite_runner(MODEL, metadata)
    print(f"Latest observation: {latest}. Forecast horizon: {(target-latest).days} day(s).")
    current = latest + timedelta(days=1)
    while current <= target:
        values = predict(features(history, current)[None, :])[0]
        print(f"{current}: cloudcover={values[0]:.1f}%, visibility={values[1]:.1f} km, humidity={values[2]:.1f}%")
        history.append(values)
        current += timedelta(days=1)
    relative_meta = MODELS_DIR / "stellaris_relative_model_metadata.json"
    if relative_meta.exists():
        meta = json.loads(relative_meta.read_text(encoding="utf-8"))
        import tensorflow as tf
        raw = dict(zip(FIELDS, values))
        inputs = np.array([[raw[f] for f in meta["features"]]], dtype=np.float32)
        inputs = ((inputs - np.array(meta["scaler_mean"], dtype=np.float32)) /
                  np.array(meta["scaler_std"], dtype=np.float32))
        interpreter = tf.lite.Interpreter(model_path=str(MODELS_DIR / "stellaris_relative_model.tflite"), num_threads=2)
        interpreter.allocate_tensors()
        interpreter.set_tensor(interpreter.get_input_details()[0]["index"], inputs)
        interpreter.invoke()
        probabilities = interpreter.get_tensor(interpreter.get_output_details()[0]["index"])[0]
        print("Relative-condition proxy:", meta["classes"][int(np.argmax(probabilities))])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("train", help="Train and evaluate using cached daily CSV files")
    run = sub.add_parser("forecast", help="Forecast from the latest seven observed days")
    run.add_argument("--date", type=date.fromisoformat, default=date.today() + timedelta(days=1))
    run.add_argument("--history", help="Additional observed CSV with datetime, cloudcover, visibility, humidity")
    run.add_argument("--update", action="store_true", help="Fetch missing historical days through yesterday first")
    args = parser.parse_args()
    try:
        if args.command == "train":
            train()
        else:
            if args.update:
                from train_stellaris_tinyml import fetch_weather
                fetch_weather()
            forecast(args.date, args.history)
    except ValueError as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
