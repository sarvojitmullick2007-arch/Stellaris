"""Opt-in extended INT8 weather forecast; no web or sensor API changes."""

import argparse
import csv
import json
from datetime import date, timedelta
from pathlib import Path

import numpy as np

from ml.weather_runtime import WeatherRunner
from ml.stellaris_forecast import FIELDS

CANDIDATE = Path(__file__).resolve().parent / "candidates" / "kolkata_extended_v1"


def read_weather_files(paths):
    """Strict daily CSV loader. Preserve date gaps; never fill targets."""
    rows = {}
    for path in paths:
        with Path(path).open(encoding="utf-8-sig", newline="") as stream:
            reader = csv.DictReader(stream, strict=True)
            keys = reader.fieldnames or []
            if len(set(keys)) != len(keys) or not set(["datetime", "name", *FIELDS]) <= set(keys):
                raise ValueError(f"Missing or duplicate CSV columns: {path}")
            for row in reader:
                if None in row or None in row.values():
                    raise ValueError(f"Malformed row: {path}:{reader.line_num}")
                day = date.fromisoformat(row["datetime"])
                if day.isoformat() != row["datetime"] or day in rows:
                    raise ValueError(f"Invalid or duplicate date: {day}")
                if row["name"].strip() != "Kolkata, WB, India":
                    raise ValueError("This candidate is scoped to Kolkata, WB, India")
                x = np.array([float(row[key]) for key in FIELDS], dtype=np.float32)
                if not np.isfinite(x).all() or not (0 <= x[0] <= 100 and x[1] >= 0 and 0 <= x[2] <= 100):
                    raise ValueError(f"Invalid weather values: {day}")
                rows[day] = x
    if not rows:
        raise ValueError("No observed weather records supplied")
    return dict(sorted(rows.items()))


def latest_history(rows, as_of=None):
    last = max(rows) if as_of is None else as_of
    if last < date.min + timedelta(days=6) or last > date.max - timedelta(days=2):
        raise ValueError("Date outside supported forecast range")
    days = [last - timedelta(days=i) for i in range(6, -1, -1)]
    if not all(day in rows for day in days):
        raise ValueError("Seven consecutive daily observations ending on the requested date required")
    return np.stack([rows[day] for day in days]), last


def demo_history():
    """Synthetic, explicitly labeled demonstration; not a dataset or measurement."""
    return np.array([[40, 3.1, 74], [32, 3.3, 71], [30, 3.2, 72],
                     [42, 3.0, 75], [35, 3.3, 70], [25, 3.5, 68],
                     [28, 3.4, 69]], dtype=np.float32), date(2026, 12, 24)


def outlook(history, last, *, source):
    runner = WeatherRunner(CANDIDATE, CANDIDATE / "forecast_calibration.json")
    forecasts = list(runner.forecast(history, last))
    # Provide exact raw INT8 output for desktop-to-ESP32 parity, not a second forecast.
    encoded = np.array([forecasts[0]["encoded_input"]], dtype=np.int8)
    forecasts[0]["expected_int8_output"] = runner.net.invoke_encoded(encoded)[0].tolist()
    for forecast in forecasts:
        forecast["esp32_serial_frame"] = ",".join(map(str, forecast["encoded_input"]))
    return {
        "model": "kolkata_extended_v1",
        "model_fingerprint": runner.fingerprint,
        "source": source,
        "last_observation": str(last),
        "weather_units": dict(zip(FIELDS, ["percent", "km", "percent"])),
        "interval_nominal": 0.9,
        "note": "Daily weather estimates, not CPCB AQI or verified astronomical observing quality. "
                "Intervals are empirical; coverage is not guaranteed.",
        "forecasts": forecasts,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    inputs = parser.add_mutually_exclusive_group(required=True)
    inputs.add_argument("--history", nargs="+", type=Path, help="Observed metric daily Kolkata CSV(s)")
    inputs.add_argument("--demo", action="store_true", help="Explicitly synthetic seven-day replay")
    parser.add_argument("--as-of", type=date.fromisoformat, help="Historical cutoff for replay")
    args = parser.parse_args()
    try:
        if args.demo:
            if args.as_of is not None:
                raise ValueError("--as-of requires --history")
            history, last = demo_history()
            source = "synthetic_demo"
        else:
            history, last = latest_history(read_weather_files(args.history), args.as_of)
            if last >= date.today():
                raise ValueError("Supply only completed historical daily observations")
            source = "historical_csv_replay" if args.as_of else "observed_csv"
        print(json.dumps(outlook(history, last, source=source), indent=2, allow_nan=False))
    except (ValueError, KeyError, OSError, csv.Error) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
