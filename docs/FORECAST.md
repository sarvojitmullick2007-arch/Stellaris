# Local STELLARIS weather forecast

The compact TFLite regressor predicts daily cloud cover (%), visibility (km), and
humidity (%) from the latest seven daily observations and the target day of year.
It runs offline using the bundled model and scaler metadata. The relative-condition
classifier is applied to the forecast as an experimental proxy.

From PowerShell in the repository, run

```powershell
.\.venv\Scripts\python.exe ml\stellaris_forecast.py forecast
```

The default target is tomorrow in the computer's local calendar. The program
recursively predicts any intervening day, up to the evaluated two-day horizon.
For newer observations, use `forecast --update` to download missing days through
yesterday, or `forecast --history path\to\observations.csv` to merge a CSV with
`datetime,cloudcover,visibility,humidity` columns. Supply complete daily values.
The update option needs internet access and respects Visual Crossing's limits.

To retrain on the cached CSVs, run

```powershell
.\.venv\Scripts\python.exe ml\stellaris_forecast.py train
```

The model and scalers are fitted on the earliest 70% of examples, with the next
15% used for early stopping and the final 15% reserved for testing. Evaluation
uses the quantized model. The metadata records mean absolute errors for one-day
and recursive two-day forecasts, persistence, and seasonal climatology.
These are historical errors, and forecast uncertainty grows with the horizon.
Daily averages cannot establish nighttime astronomical seeing or cloud conditions.

## Extended INT8 candidate

For the isolated ten-feature INT8 model, empirical intervals, OOD checks,
verified baselines and optional ESP32 serial demonstration, see
[Extended forecast](EXTENDED_FORECAST.md). This does not replace the model
or APIs described above.
