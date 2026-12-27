"""Train the STELLARIS observing-quality classifier from daily weather CSVs."""

import json
import os
import re
from datetime import date, timedelta
from io import StringIO
from pathlib import Path

import numpy as np
import pandas as pd
import requests
from sklearn.metrics import classification_report
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

ML_DIR = Path(__file__).resolve().parent
ROOT = ML_DIR.parent
DATA = ROOT / "data"
MODELS_DIR = ML_DIR / "models"
HEADERS_DIR = ROOT / "esp32" / "models"
START, END = "2022-06-01", (date.today() - timedelta(days=1)).isoformat()
BASE_FEATURES = ["cloudcover", "visibility", "humidity"]


def fetch_weather():
    DATA.mkdir(parents=True, exist_ok=True)
    key = os.environ.get("VISUAL_CROSSING_API_KEY")
    params = {"unitGroup": "metric", "include": "days", "contentType": "csv"}
    if key:
        params["key"] = key
    else:
        # Visual Crossing supports anonymous access subject to fair-use limits.
        params["source"] = "llms"
    def request_range(start, end):
        url = ("https://weather.visualcrossing.com/VisualCrossingWebServices/"
               f"rest/services/timeline/Kolkata,India/{start}/{end}")
        try:
            return requests.get(url, params=params, timeout=90)
        except requests.RequestException:
            raise SystemExit("Weather download failed; check connectivity and credentials.") from None

    def parse_response(response):
        if not response.ok:
            raise SystemExit(f"Weather download failed (HTTP {response.status_code}).")
        frame = pd.read_csv(StringIO(response.text))
        if not set(["datetime", *BASE_FEATURES]).issubset(frame.columns):
            raise SystemExit("Weather response lacks required columns.")
        return frame

    start, last = date.fromisoformat(START), date.fromisoformat(END)
    cached = set()
    for path in DATA.glob("*.csv"):
        cached.update(pd.read_csv(path, usecols=["datetime"])["datetime"].dropna().astype(str))
    missing = []
    current = start
    while current <= last:
        if current.isoformat() not in cached:
            missing.append(current)
        current += timedelta(days=1)
    # Group adjacent missing days so existing observations are never re-requested.
    ranges = []
    for day in missing:
        if ranges and day == ranges[-1][1] + timedelta(days=1):
            ranges[-1][1] = day
        else:
            ranges.append([day, day])
    for first, final in ranges:
        current = first
        frames = []
        # Anonymous access previously reported a maximum query cost of 48 days.
        window = 48 if not key else 365
        while current <= final:
            end = min(current + timedelta(days=window - 1), final)
            print(f"Downloading weather {current} through {end}")
            response = request_range(current, end)
            limit = re.search(r"maximum query cost.*?\((\d+)\)", response.text, re.I)
            if not response.ok and limit:
                window = int(limit.group(1))
                if window < 1 or window >= (end - current).days + 1:
                    raise SystemExit("Weather service returned an invalid query limit.")
                continue
            frames.append(parse_response(response))
            current = end + timedelta(days=1)
        frame = pd.concat(frames, ignore_index=True).drop_duplicates("datetime")
        destination = DATA / f"kolkata_{first}_{final}.csv"
        frame.to_csv(destination, index=False)


def load_weather():
    files = sorted(DATA.glob("*.csv"))
    if not files:
        raise SystemExit("No weather CSV files found.")
    frame = pd.concat((pd.read_csv(path) for path in files), ignore_index=True)
    if not set(["datetime", *BASE_FEATURES]).issubset(frame.columns):
        raise SystemExit("Weather CSVs lack required columns.")
    frame = frame.dropna(subset=["datetime"]).drop_duplicates("datetime", keep="last")
    frame = frame.sort_values("datetime")
    frame = frame[(frame.datetime >= START) & (frame.datetime <= END)]
    features = BASE_FEATURES + (["pm25"] if "pm25" in frame.columns else [])
    frame[features] = frame[features].apply(pd.to_numeric, errors="coerce")
    frame = frame.dropna(subset=features)
    if frame.empty:
        raise SystemExit("No complete weather observations remain.")
    good = (frame.cloudcover < 25) & (frame.visibility >= 8)
    moderate = (frame.cloudcover < 60) & (frame.visibility >= 5)
    if "pm25" in features:
        good &= frame.pm25 < 60
        moderate &= frame.pm25 < 120
    labels = np.select([good, moderate], [2, 1], default=0).astype(np.int32)
    return frame[features].to_numpy(dtype=np.float32), labels, features


def train_export(x, y, features, splits, stem, header_name, symbol, names, label_info, compact=False):
    import tensorflow as tf

    train, validation, test = splits
    scaler = StandardScaler().fit(x[train])
    x_train, x_val, x_test = [scaler.transform(x[index]).astype(np.float32)
                              for index in (train, validation, test)]
    print("MODEL", stem)
    print("SPLIT_SIZES", len(train), len(validation), len(test))
    print("FEATURES", features)
    print("SCALER_MEAN", scaler.mean_)
    print("SCALER_STD", scaler.scale_)
    tf.keras.utils.set_random_seed(42)
    hidden = [tf.keras.layers.Dense(8, activation="relu")] if compact else [
        tf.keras.layers.Dense(16, activation="relu"), tf.keras.layers.Dense(16, activation="relu")]
    model = tf.keras.Sequential([tf.keras.layers.Input(shape=(len(features),)), *hidden,
                                 tf.keras.layers.Dense(3, activation="softmax")])
    optimizer = tf.keras.optimizers.Adam(learning_rate=0.003 if compact else 0.001)
    model.compile(optimizer=optimizer, loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    history = model.fit(x_train, y[train], validation_data=(x_val, y[validation]),
                        epochs=40 if compact else 60, batch_size=32, verbose=2,
                        callbacks=[tf.keras.callbacks.EarlyStopping(
                            monitor="val_loss", patience=8, min_delta=1e-4,
                            restore_best_weights=True)])
    predictions = model.predict(x_test, verbose=0).argmax(axis=1)
    print("FLOAT32_EVALUATION")
    print(classification_report(y[test], predictions, labels=[0, 1, 2],
                                target_names=names, zero_division=0))
    converter = tf.lite.TFLiteConverter.from_keras_model(model)
    converter.optimizations = [tf.lite.Optimize.DEFAULT]

    def representative_data():
        for row in x_train[np.linspace(0, len(x_train) - 1, min(200, len(x_train)), dtype=int)]:
            yield [row.reshape(1, -1)]

    converter.representative_dataset = representative_data
    converter.target_spec.supported_ops = [tf.lite.OpsSet.TFLITE_BUILTINS_INT8]
    converter.inference_input_type = tf.float32
    converter.inference_output_type = tf.float32
    model_bytes = converter.convert()
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    HEADERS_DIR.mkdir(parents=True, exist_ok=True)
    (MODELS_DIR / f"{stem}.tflite").write_bytes(model_bytes)
    rows = ["  " + ", ".join(f"0x{b:02x}" for b in model_bytes[i:i+12]) + ","
            for i in range(0, len(model_bytes), 12)]
    guard = header_name.upper().replace(".", "_")
    header = (f"#ifndef {guard}\n#define {guard}\n\n"
              f"const unsigned char {symbol}[] = {{\n" + "\n".join(rows) +
              f"\n}};\nconst unsigned int {symbol}_len = {len(model_bytes)};\n\n#endif\n")
    (HEADERS_DIR / header_name).write_text(header, encoding="utf-8")
    interpreter = tf.lite.Interpreter(model_content=model_bytes)
    inp = interpreter.get_input_details()[0]
    interpreter.resize_tensor_input(inp["index"], x_test.shape, strict=False)
    interpreter.allocate_tensors()
    interpreter.set_tensor(inp["index"], x_test)
    interpreter.invoke()
    quantized_predictions = interpreter.get_tensor(interpreter.get_output_details()[0]["index"]).argmax(axis=1)
    print("TFLITE_EVALUATION")
    print(classification_report(y[test], quantized_predictions, labels=[0, 1, 2],
                                target_names=names, zero_division=0))
    metadata = {"features": features, "scaler_mean": scaler.mean_.tolist(),
                "scaler_std": scaler.scale_.tolist(), "classes": names,
                "labels": label_info, "hidden_units": [8] if compact else [16, 16],
                "epochs_run": len(history.history["loss"]),
                "split_sizes": [len(train), len(validation), len(test)]}
    (MODELS_DIR / f"{stem}_metadata.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    print(f"{stem}.tflite: {len(model_bytes)} bytes")


def main():
    fetch_weather()
    x, y, features = load_weather()
    print("Weather data provided by Visual Crossing Weather — https://www.visualcrossing.com/")
    counts = {i: int(np.sum(y == i)) for i in range(3)}
    print("ABSOLUTE_CLASS_COUNTS", counts)
    if any(count == 0 for count in counts.values()):
        print("WARNING: Some absolute classes are absent. Accuracy cannot measure three-class performance.")
    indices = np.arange(len(y))
    train_pool, test = train_test_split(indices, test_size=0.2, random_state=42, stratify=y)
    train, validation = train_test_split(train_pool, test_size=0.15, random_state=42,
                                        stratify=y[train_pool])
    train_export(x, y, features, (train, validation, test), "stellaris_model", "model_data.h",
                 "stellaris_model", ["Poor", "Moderate", "Good"],
                 {"mode": "absolute", "good": "cloudcover < 25 and visibility >= 8 and pm25 < 60 if present",
                  "moderate": "cloudcover < 60 and visibility >= 5 and pm25 < 120 if present"})

    # Experimental relative proxy. Fit cutoffs on the earliest training data only.
    n = len(y)
    train, validation, test = np.split(indices, [int(n * 0.7), int(n * 0.8)])
    score = 0.7 * (1 - np.clip(x[:, 0] / 100, 0, 1)) + 0.3 * np.clip(x[:, 1] / 8, 0, 1)
    cutoffs = np.quantile(score[train], [1 / 3, 2 / 3])
    relative_y = np.digitize(score, cutoffs).astype(np.int32)
    print("RELATIVE_CLASS_COUNTS", {i: int(np.sum(relative_y == i)) for i in range(3)})
    print("RELATIVE_CUTOFFS", cutoffs)
    train_export(x, relative_y, features, (train, validation, test), "stellaris_relative_model",
                 "relative_model_data.h", "stellaris_relative_model", ["Lower", "Middle", "Upper"],
                 {"mode": "experimental_relative_proxy", "score":
                  "0.7*(1-clip(cloudcover/100,0,1))+0.3*clip(visibility/8,0,1)",
                  "cutoffs": cutoffs.tolist(), "split": "chronological 70/10/20"}, compact=True)


if __name__ == "__main__":
    main()
