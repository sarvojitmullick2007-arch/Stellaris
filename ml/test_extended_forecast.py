"""Focused tests runnable without the web stack: python -m unittest ml.test_extended_forecast."""

import json
import re
import shutil
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

import numpy as np

from ml.extended_forecast import CANDIDATE, demo_history, latest_history, outlook, read_weather_files
from ml.reproduce_extended_forecast import forecast_pairs
from ml.weather_runtime import WeatherRunner, make_features


class ExtendedForecastTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.runner = WeatherRunner(CANDIDATE, CANDIDATE / "forecast_calibration.json")

    def test_archive_and_device_header_match_binary(self):
        model = CANDIDATE / "stellaris_forecast.tflite"
        header = (CANDIDATE / "forecast_model_data.h").read_text()
        self.assertIn("alignas(16) const unsigned char", header)
        self.assertEqual(bytes(int(s, 16) for s in re.findall(r"0x([0-9a-fA-F]{2})", header)),
                         model.read_bytes())
        device = CANDIDATE.parents[2] / "esp32/extended_forecast_demo/forecast_model_data.h"
        self.assertEqual(device.read_bytes(), (CANDIDATE / "forecast_model_data.h").read_bytes())
        self.assertEqual(len(model.read_bytes()), 3272)
        self.assertEqual(self.runner.fingerprint,
                         "9a4b60127a4ee7fb9420ec065e3cf7a281d3578ccdd387eed56aaef74669864f")

    def test_contract_and_demo_vector(self):
        self.assertEqual(self.runner.meta["input"]["shape"], [1, 10])
        self.assertEqual(self.runner.meta["output"]["shape"], [1, 3])
        h, last = demo_history()
        result = outlook(h, last, source="synthetic_demo")
        self.assertEqual(result["source"], "synthetic_demo")
        day1, day2 = result["forecasts"]
        self.assertEqual(day1["encoded_input"], [-17,22,-16,-12,12,-9,1,69,9,70])
        self.assertEqual(day1["expected_int8_output"], [-17,7,-14])
        self.assertEqual(day1["esp32_serial_frame"], "-17,22,-16,-12,12,-9,1,69,9,70")
        sketch = (CANDIDATE.parents[2] / "esp32/extended_forecast_demo/extended_forecast_demo.ino").read_text()
        for key, values in (("kDemoInput", day1["encoded_input"]), ("kDemoExpected", day1["expected_int8_output"])):
            raw = re.search(rf"{key}\[\d+\] = \{{([^}}]+)\}}", sketch).group(1)
            self.assertEqual([int(v) for v in raw.split(",")], values)
        for key, meta_key, field in (("kInputScale","input","scale"), ("kOutputScale","output","scale"),
                                     ("kInputZero","input","zero_point"), ("kOutputZero","output","zero_point")):
            raw = re.search(rf"{key} = ([^;]+);", sketch).group(1).removesuffix("f")
            self.assertAlmostEqual(float(raw), self.runner.meta[meta_key][field], places=8)
        for key, field in (("kYMean","y_mean"), ("kYStd","y_std")):
            raw = re.search(rf"{key}\[3\] = \{{([^}}]+)\}}", sketch).group(1)
            np.testing.assert_allclose([float(v.strip().removesuffix("f")) for v in raw.split(",")],
                                       self.runner.meta[field])
        self.assertEqual(day2["date"], "2026-12-26")
        for day in (day1, day2):
            for k in ("cloudcover", "visibility", "humidity"):
                self.assertLessEqual(day["lower"][k], day["weather"][k])
                self.assertLessEqual(day["weather"][k], day["upper"][k])
        np.testing.assert_allclose(list(day1["weather"].values()), [27.92557,3.08153,69.04065], atol=0.0001)
        self.assertFalse(day1["ood_warning"])

    def test_ood_and_saturation(self):
        h, last = demo_history()
        h[:, 1] = 99
        rows = list(self.runner.forecast(h, last))
        self.assertTrue(rows[0]["ood_warning"])
        self.assertIn("last_visibility", rows[0]["ood_features"])
        self.assertIn("last_visibility", rows[0]["quantization_clipped_features"])
        self.assertTrue(rows[1]["upstream_warning"])
        self.assertTrue(rows[1]["interval_caution"])

    def test_calendar_and_order(self):
        h, _ = demo_history()
        raw = make_features(h, date(2024, 2, 29), True)
        np.testing.assert_array_equal(raw[:3], h[-1])
        np.testing.assert_allclose(raw[3:6], h.mean(0))
        self.assertAlmostEqual(float(raw[8]), np.sin(2*np.pi*2/12), places=6)
        self.assertAlmostEqual(float(raw[9]), .5, places=6)

    def test_gap_and_as_of(self):
        h, last = demo_history()
        rows = {last-timedelta(days=6-i): v for i,v in enumerate(h)}
        rows[last+timedelta(days=2)] = h[-1]
        with self.assertRaises(ValueError):
            latest_history(rows)
        np.testing.assert_array_equal(latest_history(rows, last)[0], h)
        del rows[last-timedelta(days=3)]
        with self.assertRaises(ValueError):
            latest_history(rows, last)

    def test_invalid_physical_values(self):
        h, last = demo_history()
        h[0,0] = float("nan")
        with self.assertRaises(ValueError):
            make_features(h, last, True)

    def test_calibration_binding(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/"cal.json"
            calibration = json.loads((CANDIDATE/"forecast_calibration.json").read_text())
            calibration["fingerprint"] = "0"*64
            path.write_text(json.dumps(calibration))
            with self.assertRaisesRegex(ValueError, "different forecast"):
                WeatherRunner(CANDIDATE, path)

    def test_tensor_metadata_validation(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)
            shutil.copy(CANDIDATE/"stellaris_forecast.tflite", path)
            meta = json.loads((CANDIDATE/"stellaris_forecast_metadata.json").read_text())
            meta["input"]["zero_point"] += 1
            (path/"stellaris_forecast_metadata.json").write_text(json.dumps(meta))
            with self.assertRaisesRegex(ValueError, "tensor metadata mismatch"):
                WeatherRunner(path)

    def test_csv_validation(self):
        header = "datetime,name,cloudcover,visibility,humidity\n"
        line = '2025-01-01,"Kolkata, WB, India",50,3,70\n'
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp)/"history.csv"
            p.write_text(header+line)
            self.assertEqual(len(read_weather_files([p])), 1)
            for invalid in (line+line, line.replace("Kolkata", "Delhi"),
                            line.replace(",50,", ",101,"), line.replace(",3,", ",nan,")):
                p.write_text(header+invalid)
                with self.assertRaises(ValueError):
                    read_weather_files([p])

    def test_recursive_origins_ignore_gaps_and_actual_future(self):
        h, last = demo_history()
        dates = [last, last+timedelta(days=1), last+timedelta(days=3)]
        histories = np.stack([h, h+1, h+2])
        collected = []
        def predict(raw):
            collected.append(raw.copy())
            return np.repeat([[15.,3.,60.]],len(raw),axis=0)
        _, second, origins = forecast_pairs(predict,histories,dates,True)
        np.testing.assert_array_equal(origins,[0])
        np.testing.assert_array_equal(collected[1][0,:3],[15.,3.,60.])
        self.assertEqual(second.shape,(1,3))

    def test_archived_error_reproduction(self):
        old = json.loads((CANDIDATE/"results.json").read_text())
        verified = json.loads((CANDIDATE/"verified_evaluation.json").read_text())
        self.assertEqual(verified["model_fingerprint"], self.runner.fingerprint)
        for phase in ("validation","test"):
            for horizon in ("1","2"):
                for name in ("existing","previous_int8","extended_int8","persistence"):
                    for metric in ("mae","rmse","bias"):
                        np.testing.assert_allclose(old[phase][horizon]["models"][name][metric],
                            verified[phase][horizon]["models"][name][metric], atol=2e-6)
        self.assertTrue(verified["test_is_previously_examined"])


if __name__ == "__main__":
    unittest.main()
