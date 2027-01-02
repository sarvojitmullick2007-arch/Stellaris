"""Re-evaluate or retrain the extended candidate using the exact five source CSVs."""

import argparse
import hashlib
import json
from datetime import date, timedelta
from pathlib import Path

import numpy as np
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler

from ml.extended_forecast import CANDIDATE, read_weather_files
from ml.stellaris_forecast import MODELS_DIR, clip_weather, supervised
from ml.weather_runtime import WeatherRunner, make_features, scalers


def metrics(actual, predicted):
    if not len(actual):
        return None
    error = np.asarray(predicted, float) - actual
    return {
        "mae": np.abs(error).mean(axis=0).tolist(),
        "rmse": np.sqrt((error**2).mean(axis=0)).tolist(),
        "bias": error.mean(axis=0).tolist(),
    }


def forecast_pairs(predict, history, days, expanded):
    first = predict(np.stack([make_features(h, d, expanded) for h, d in zip(history, days)]))
    # The second horizon may only use the first prediction, never its actual target.
    origins = np.array([i for i in range(len(days) - 1)
                        if days[i + 1] == days[i] + timedelta(days=1)], dtype=int)
    second = predict(np.stack([make_features([*history[i, 1:], first[i]], days[i + 1], expanded)
                               for i in origins])) if len(origins) else np.empty((0, 3))
    return first, second, origins


def source_data(directory, metadata):
    files = [Path(directory) / name for name in metadata["source_sha256"]]
    hashes = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in files}
    if hashes != metadata["source_sha256"]:
        raise ValueError("Source CSV SHA-256 mismatch")
    rows = read_weather_files(files)
    x, y, days, history = supervised(rows)
    a = days.index(date(2025, 8, 13))
    b = days.index(date(2026, 4, 19))
    if (len(rows), len(x), a, b-a, len(x)-b) != (2399, 2378, 1879, 249, 250):
        raise ValueError("Unexpected dataset or split sizes")
    expanded = np.stack([make_features(h, d, True) for h, d in zip(history, days)])
    for prefix, values in (("x", expanded), ("y", y)):
        scaler = StandardScaler().fit(values[:a])
        mean, std = scalers(metadata, prefix, values.shape[1])
        if not (np.allclose(scaler.mean_, mean, atol=1e-6, rtol=1e-7)
                and np.allclose(scaler.scale_, std, atol=1e-6, rtol=1e-7)):
            raise ValueError("Training scaler mismatch: " + prefix)
    return rows, hashes, (x, y, days, history, a, b), expanded


def ridge_baseline(x, y, a, tune_end):
    sx, sy = StandardScaler().fit(x[:a]), StandardScaler().fit(y[:a])
    train_x, train_y = sx.transform(x[:a]), sy.transform(y[:a])
    tune_x, tune_y = sx.transform(x[a:tune_end]), sy.transform(y[a:tune_end])
    candidates = []
    for alpha in (0.01, 0.1, 1.0, 10.0, 100.0):
        model = Ridge(alpha=alpha).fit(train_x, train_y)
        candidates.append((float(np.mean((model.predict(tune_x) - tune_y)**2)), alpha, model))
    _, alpha, model = min(candidates, key=lambda row: row[:2])

    def predict(raw):
        return clip_weather(sy.inverse_transform(model.predict(sx.transform(raw))))

    return predict, alpha


def evaluate(directory, output, retrain=False):
    output = Path(output)
    if output.exists():
        raise FileExistsError("Choose a new output directory")
    metadata = json.loads((CANDIDATE / "stellaris_forecast_metadata.json").read_text())
    rows, hashes, data, expanded = source_data(directory, metadata)
    x, y, days, history, a, b = data
    tune_end = a + (b-a)//2
    ridge, alpha = ridge_baseline(expanded, y, a, tune_end)
    current = WeatherRunner(MODELS_DIR)
    prior = WeatherRunner(CANDIDATE.parent / "kolkata_v1")
    candidate = WeatherRunner(CANDIDATE, CANDIDATE / "forecast_calibration.json")
    output.mkdir(parents=True, exist_ok=False)
    methods = {"existing": (current.predict, False),
               "previous_int8": (prior.predict, True),
               "extended_int8": (candidate.predict, True),
               "ridge": (ridge, True)}
    if retrain:
        from ml.forecast_candidate import train_candidate
        candidate, fp = train_candidate(data, output / "extended_candidate", hashes)
        methods["extended_float"] = (fp, True)
        methods["extended_int8"] = (candidate.predict, True)
    report = {
        "fields": ["cloudcover_percent", "visibility_km", "humidity_percent"],
        "source_sha256": hashes, "model_fingerprint": candidate.fingerprint,
        "daily_rows": len(rows), "windows": len(x),
        "train": a, "validation_count": b-a, "test_count": len(x)-b,
        "train_end": str(days[a-1]), "tuning_end": str(days[tune_end-1]),
        "calibration_start": str(days[tune_end]), "calibration_end": str(days[b-1]),
        "test_dates": [str(days[b]), str(days[-1])],
        "test_is_previously_examined": True, "ridge_alpha": alpha,
        "diagnostic_labels": {"Poor": 0, "Moderate": 0, "Good": 0},
        "model_bytes": candidate.meta["bytes"],
    }
    for cloud, visibility, _ in rows.values():
        label = "Good" if cloud < 25 and visibility >= 8 else (
            "Moderate" if cloud < 60 and visibility >= 5 else "Poor")
        report["diagnostic_labels"][label] += 1
    margins = {}
    for split, start, stop in (("validation", a, b), ("test", b, len(y))):
        dates = days[start:stop]
        h = history[start:stop]
        pairs = {name: forecast_pairs(fn, h, dates, ex) for name, (fn, ex) in methods.items()}
        origins = pairs["extended_int8"][2]
        predictions = {name: values[:2] for name, values in pairs.items()}
        predictions["persistence"] = (h[:, -1], h[origins, -1])
        report[split] = {}
        for step, indices in ((1, np.arange(len(dates))), (2, origins + 1)):
            truth = y[start+indices]
            target_dates = [dates[i] for i in indices]
            winter = np.array([d.month in (12, 1, 2) for d in target_dates])
            pred = {name: values[step-1] for name, values in predictions.items()}
            key = str(step)
            errors = np.abs(truth-pred["extended_int8"])
            row = {"n": len(truth), "models": {name: metrics(truth, p) for name, p in pred.items()},
                   "winter": {"n": int(winter.sum()), "models": {
                       name: metrics(truth[winter], p[winter]) for name, p in pred.items()}}}
            if split == "validation":
                # Match the original experiment: only origins in the late validation block.
                origin_indices = indices - (step-1)
                margin = np.quantile(errors[origin_indices >= tune_end-a], .9, axis=0, method="higher")
                if not retrain and not np.allclose(margin, candidate.margins[key], atol=1e-5, rtol=1e-6):
                    raise ValueError("Archived validation residual margins did not reproduce")
                margins[key] = margin.tolist()
                row["margins"] = margins[key]
            else:
                row["coverage"] = (errors <= np.array(margins[key])).mean(axis=0).tolist()
            report[split][key] = row
    if retrain:
        (output / "extended_candidate" / "forecast_calibration.json").write_text(json.dumps({
            "fingerprint": candidate.fingerprint, "nominal": .9, "source": "late validation residuals",
            "margins": margins}, indent=2)+"\n")
    (output / "evaluation.json").write_text(json.dumps(report, indent=2, allow_nan=False)+"\n")
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--retrain", action="store_true", help="Fit a separate candidate, never overwrite")
    args = parser.parse_args()
    try:
        report = evaluate(args.data_dir, args.output, args.retrain)
    except (ValueError, OSError, KeyError) as exc:
        parser.error(str(exc))
    print(json.dumps(report, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
