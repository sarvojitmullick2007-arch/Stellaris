# STELLARIS extended INT8 weather forecast

## Status

Opt-in candidate, not a replacement for the existing dashboard classifier or bundled
weather forecast. The candidate is the original extended-forecast ZIP artifact,
imported byte-for-byte. It predicts **daily cloud cover (%), visibility (km), and
humidity (%)**, not AQI, sky brightness, or verified observing quality.

- 2,399 daily Kolkata records (2012, 2017 and June 2022–December 2026).
- 2,378 complete seven-day input windows; no bridging missing years or target imputation.
- 1,879 chronological training targets through 2025-08-12; 249 validation targets
  divided into early model selection and late interval calibration; 250 test targets
  from 2026-04-19 to 2026-12-24. This test was previously examined, not a fresh holdout.
- Train-only feature/output scalers and train-only PTQ representative inputs.
- 10 features: last daily weather triple, trailing seven-day weather means,
  day-of-year sine/cosine, month sine/cosine. Daily data cannot support hour-of-day features.
- 16/8 hidden-unit MLP, three fully connected operators, 3,272-byte TFLite file,
  full INT8 input `[1, 10]` and output `[1, 3]`. The old eight-input float32
  interface is incompatible and remains untouched.

`ml/candidates/kolkata_extended_v1/` contains the exact TFLite, metadata,
aligned header, calibration and original results, plus independently re-evaluated
metrics. `ml/candidates/kolkata_v1/` contains the earlier quantized reference
used in the experiment. Both are isolated from `ml/models/`.

## Run the demo (Windows PowerShell, from repository root)

Use a Python 3.12 environment, separate from the working web backend:

```powershell
py -3.12 -m venv .venv-ml
.\.venv-ml\Scripts\python.exe -m pip install -r ml\requirements-evaluation.txt
.\.venv-ml\Scripts\python.exe -m ml.extended_forecast --demo
.\.venv-ml\Scripts\python.exe -m unittest ml.test_extended_forecast -v
```

The demo uses seven **synthetic** daily weather triples. Each forecast includes its
target date, point estimate, 90%-nominal validation-residual interval, z-scores,
3-sigma OOD warnings, quantization saturation flags and an ESP32 serial frame.
Day two uses day one's prediction; an upstream warning remains visible. Intervals
are marginal empirical ranges, not guarantees; caution is indicated if inputs
are atypical or clipped.

For real daily history, supply metric CSV(s) of completed observed days with
`datetime,name,cloudcover,visibility,humidity`. Use the exact site name
`Kolkata, WB, India`. Only the last seven consecutive observed days are accepted;
no future target values are substituted. For a historical replay use `--as-of`.

```powershell
.\.venv-ml\Scripts\python.exe -m ml.extended_forecast --history "C:\path\to\history.csv"
.\.venv-ml\Scripts\python.exe -m ml.extended_forecast --history "C:\path\to\history.csv" --as-of 2026-12-20
```

## Reproduce the historical evaluation

Keep the five original Visual Crossing CSVs in a private directory (not GitHub).
Their exact filenames and hashes are in the candidate metadata; the script
rejects mismatches and derives chronological splits and scalers again.
The new evaluation includes ridge (alpha selected on early validation),
persistence, existing and both integer candidates, including winter (Dec–Feb)
MAE/RMSE, bias and interval coverage. The original full-float comparison is
preserved in `results.json`. Run into a **new** output directory:

```powershell
.\.venv-ml\Scripts\python.exe -m ml.reproduce_extended_forecast --data-dir "C:\path\to\private-data" --output "C:\path\to\new-evaluation"
```

To reproduce training rather than simply evaluate the saved binaries, install
the separate training requirements and add `--retrain` with a different new
output directory. This does not overwrite a deployed model. Exact floating
point weights can vary by training runtime; audit results before deployment.
The legacy training command still overwrites legacy artifacts, so do not use it
for extended experiments.

Weather data provided by Visual Crossing Weather; keep raw exports private and
check redistribution terms. The 75% hourly completeness rule cannot be verified
from daily CSVs alone; this experiment verifies daily records and complete windows.

## Independently reproduced results

Next-day MAE on April 19–December 24, 2026 (250 forecasts):

| Model | Cloud cover (pp) | Visibility (km) | Humidity (pp) |
|---|---:|---:|---:|
| Persistence | 10.8084 | 0.3388 | 3.9560 |
| Ridge | 10.0890 | 0.2955 | 3.7095 |
| Existing TFLite | 10.6237 | 0.2892 | 3.8462 |
| Previous INT8 | 10.3470 | 0.2923 | 3.9408 |
| Extended INT8 | 10.3417 | 0.2883 | 3.7635 |

The new candidate improves on the existing model for all three day-one MAEs in
this historical period, but ridge leads on cloud cover and humidity. Its
day-two cloud error is slightly worse than the existing model. The test covers
only 250 days (not a full year); winter includes 24 December days, and the
candidate's winter cloud error is worse than persistence. The validation winter
has 90 days (December–February). Do not claim universal superiority.

Day-one empirical coverage by field is 94%, 86%, 97.2%; day two is 93.2%,
88.8%, 96.8%. The reference is a nominal marginal 90%, not a certified
confidence level. Report coverage and MAE/RMSE by variable rather than one
misleading accuracy percentage. A later untouched holdout is needed.

The absolute classifier labels still collapse: 2,396 Poor, 3 Moderate,
0 Good by its formula. These are not independently observed astronomical labels.
Keep it separate; do not use the new forecaster's outputs to manufacture labels
or infer AQI from light.

## Optional ESP32 TinyML demonstration with the 3-pin LDR

The existing Wi-Fi heartbeat sketch and backend are unchanged. For an optional,
**separate serial-only ML demonstration**, open
`esp32/extended_forecast_demo/extended_forecast_demo.ino` in Arduino IDE.
It embeds the same 16-byte aligned const model array (intended for Flash), registers only
FullyConnected, validates tensor types/shapes/quantization, and reports actual
inference latency and its INT8 output. It starts with a labeled synthetic parity
vector. A 16 KiB tensor arena is a starting capacity, not measured RAM use.
Use an ESP32-compatible TFLite Micro library with the four-argument
`MicroInterpreter` constructor and `MicroMutableOpResolver`. Build and library
compatibility, tensor arena allocation, inference timing and parity must be
confirmed on the actual board; no hardware test was conducted here.

1. Save your working firmware and settings first; flashing the optional sketch
   temporarily replaces the heartbeat program. Use the existing board
   selection and known working LDR wiring (GPIO27 in the committed sketch).
2. Open Serial Monitor at 115200 baud; confirm `synthetic_demo`,
   raw output approximately `[-17,7,-14]` (one INT8 step tolerance per component),
   the parity result, and a measured `inference_us` value.
3. Cover/uncover the LDR and rerun inference by sending the exact
   `esp32_serial_frame` from the Python demo with a newline.
   The LDR HIGH/LOW state is independent of the forecast, not a lux reading.
4. To run a forecast from real daily weather, use the Python CLI with your
   observed CSV and send its frame. The host performs calendar encoding,
   scaling and quantization; the ESP32 executes the quantized network and
   decodes its outputs. Do not claim the LDR supplies humidity, visibility or
   cloud cover. Show weather, intervals and OOD checks on the host CLI.
5. Reflash your original heartbeat sketch to restore dashboard connectivity.

The demo is intentionally not wired into the existing backend/frontend. It
does not report simulated lux as measured data or send synthetic readings
to the live sensor routes. Before a competition presentation, verify serial
results and the board's latency; only report measured hardware claims.
