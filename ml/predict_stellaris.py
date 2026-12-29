"""Run local STELLARIS TFLite inference with the exported scaler metadata."""

import argparse
import json
import math
from pathlib import Path

MODELS_DIR = Path(__file__).resolve().parent / "models"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", choices=["relative", "absolute"], default="relative")
    parser.add_argument("--cloudcover", type=float, help="Cloud cover in percent")
    parser.add_argument("--visibility", type=float, help="Visibility in kilometres")
    parser.add_argument("--humidity", type=float, help="Relative humidity in percent")
    parser.add_argument("--pm25", type=float, help="PM2.5 in micrograms per cubic metre, if required")
    parser.add_argument("--demo", action="store_true", help="Run three example inputs")
    args = parser.parse_args()
    stem = "stellaris_relative_model" if args.model == "relative" else "stellaris_model"
    metadata = json.loads((MODELS_DIR / f"{stem}_metadata.json").read_text(encoding="utf-8"))
    features = metadata["features"]
    if args.demo:
        if "pm25" in features:
            parser.error("Demo inputs do not include PM2.5 required by this model")
        samples = [dict(cloudcover=c, visibility=v, humidity=h)
                   for c, v, h in [(85, 1.5, 90), (50, 3.2, 75), (10, 4.5, 60)]]
    else:
        sample = {}
        for feature in features:
            value = getattr(args, feature, None)
            if value is None:
                parser.error(f"--{feature} is required")
            sample[feature] = value
        samples = [sample]
    for sample in samples:
        for feature, value in sample.items():
            if not math.isfinite(value) or value < 0 or (feature in ("cloudcover", "humidity") and value > 100):
                parser.error(f"Invalid value for {feature}")

    import numpy as np
    import tensorflow as tf

    x = np.array([[sample[f] for f in features] for sample in samples], dtype=np.float32)
    x = ((x - np.array(metadata["scaler_mean"], dtype=np.float32)) /
         np.array(metadata["scaler_std"], dtype=np.float32))
    interpreter = tf.lite.Interpreter(model_path=str(MODELS_DIR / f"{stem}.tflite"))
    inp = interpreter.get_input_details()[0]
    interpreter.resize_tensor_input(inp["index"], x.shape, strict=False)
    interpreter.allocate_tensors()
    interpreter.set_tensor(inp["index"], x)
    interpreter.invoke()
    results = interpreter.get_tensor(interpreter.get_output_details()[0]["index"])
    if args.model == "relative":
        print("Experimental relative-condition proxy")
    else:
        print("Absolute model: training data contained only Poor examples")
    for sample, probabilities in zip(samples, results):
        label = metadata["classes"][int(np.argmax(probabilities))]
        scores = ", ".join(f"{name}={float(p):.1%}" for name, p in zip(metadata["classes"], probabilities))
        print(f"{sample} -> {label} ({scores})")


if __name__ == "__main__":
    main()
