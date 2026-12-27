# STELLARIS — An AQI-Integrated Intelligent Astronomical Observation System

STELLARIS is a full-stack astronomical observation and environmental telemetry platform combining **ESP32 + TSL2591** ambient light sensing, **CPCB / air-quality** particulate monitoring, **OpenCV** smartphone night-sky image analysis, and **Skyfield (JPL DE421)** astronomical ephemeris calculations.

---

## Scientific Integrity & Measurement Scope

- **TSL2591 Ambient Light (lux):** Reported strictly as local ambient illuminance in `lux` for relative light-condition monitoring. It is **not** converted into calibrated astronomical sky brightness (SQM mag/arcsec²) or limiting stellar magnitude.
- **AQI & PM2.5:** Treated as environmental particulate indicators (Indian CPCB NAQI classification), **not** direct measurements of cloud cover or astronomical seeing.
- **OpenCV Sky Image Analysis:** Brightness, RMS contrast, Laplacian sharpness, uncalibrated bright-point candidates, and indicative cloud-like region masks carry explicit smartphone camera caveats (ISO, exposure, compression, skyglow).
- **Honest Availability:** Offline hardware and unreachable AQI feeds are never fabricated; the UI explicitly differentiates **Live**, **Cached**, **Manual**, **Simulated (Demo)**, and **Unavailable / Awaiting Data** states.

---

## Technology Stack

- **Backend:** Python 3.13, FastAPI, SQLAlchemy, SQLite, WebSockets
- **Image Processing:** OpenCV (`opencv-python-headless`), NumPy
- **Astronomy Engine:** Skyfield + JPL `de421.bsp` ephemeris
- **Reporting:** CSV export + ReportLab PDF generation
- **Frontend:** React 18, Vite, Lucide Icons, custom deep-space SVG/Canvas telemetry charts
- **Hardware Firmware:** ESP32 + Adafruit TSL2591 (I2C over Wi-Fi)

---

## Folder Structure

```text
Stellaris/
├── backend/
│   ├── main.py                  # FastAPI entry point, WebSocket & SPA serving
│   ├── config.py                # Environment configuration
│   ├── database.py              # SQLite engine & initialization
│   ├── models.py                # SQLAlchemy ORM tables
│   ├── schemas.py               # Pydantic validation schemas
│   ├── prediction_schemas.py    # Pydantic schemas for TFLite prediction API
│   ├── requirements.txt
│   ├── routes/                  # Modular REST API routers
│   ├── services/                # Sensor, AQI, OpenCV, Skyfield, Planner, Report, TFLite services
│   ├── utils/                   # WebSocket manager & validators
│   └── data/                    # SQLite DB, de421.bsp ephemeris, uploads/, processed/
├── data/
│   └── README.md                # Weather history cache & Visual Crossing attribution
├── docs/
│   └── FORECAST.md              # Local TinyML weather forecast guide
├── esp32/
│   ├── stellaris_tsl2591.ino    # ESP32 + TSL2591 Arduino Wi-Fi sketch
│   └── models/                  # Exported TinyML C byte-array headers for ESP32
├── frontend/
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── api/client.js
│       ├── context/AppContext.jsx
│       ├── components/          # Sidebar, Topbar, StatCard, Charts, MoonPhaseSvg, etc.
│       └── pages/               # All interactive dashboard pages
├── ml/
│   ├── train_stellaris_tinyml.py # Train & export TFLite classifiers + ESP32 headers
│   ├── predict_stellaris.py     # Local TFLite CLI inference
│   ├── stellaris_forecast.py    # Local recursive TFLite weather forecaster
│   └── models/                  # Exported .tflite models & scaler metadata JSONs
├── tests/
│   ├── test_api.py              # End-to-end pytest API & scientific integrity tests
│   └── test_prediction.py       # TFLite prediction endpoint integration tests
├── .env.example
├── .gitignore
├── pytest.ini
└── README.md
```

---

## Installation & Startup

### 1. Environment Variables
Copy `.env.example` to `.env` if you want custom settings or a CPCB `data.gov.in` API key:

```powershell
copy .env.example .env
```

Key variables:
- `STELLARIS_DEFAULT_LOCATION`, `STELLARIS_DEFAULT_LAT`, `STELLARIS_DEFAULT_LON`, `STELLARIS_DEFAULT_TIMEZONE`
- `STELLARIS_SENSOR_OFFLINE_SECONDS` (default `120`)
- `CPCB_API_KEY` (optional `data.gov.in` key for official CPCB stations; without it, STELLARIS tries Open-Meteo or lets you log manual CPCB station readings)

### 2. Backend Setup
```powershell
pip install -r backend/requirements.txt
```

Start the FastAPI backend:
```powershell
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```
Swagger / OpenAPI docs are available at `http://localhost:8000/docs`.

### 3. Frontend Setup & Production Build
```powershell
cd frontend
npm install
npm run build
```
Once built (`frontend/dist`), FastAPI automatically serves the complete web app at `http://localhost:8000`.
For Vite hot-reload development, run `npm run dev` inside `frontend/` (proxies `/api` and `/ws` to port `8000`).

---

## ESP32 + TSL2591 Connection Instructions

1. Wire TSL2591 to ESP32 I2C pins: `VIN -> 3.3V`, `GND -> GND`, `SDA -> GPIO 21`, `SCL -> GPIO 22`.
2. Open `esp32/stellaris_tsl2591.ino` in Arduino IDE, set `WIFI_SSID`, `WIFI_PASSWORD`, and `STELLARIS_ENDPOINT` (your host LAN IP on port `8000`).
3. Flash to ESP32. Readings are posted to `POST /api/sensors/readings`.

---

## Key API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `GET` | `/api/overview` | Aggregated dashboard snapshot |
| `POST` | `/api/sensors/readings` | Ingest ESP32 + TSL2591 lux telemetry |
| `GET` | `/api/sensors/latest` | Latest real (or optional simulated) reading & status |
| `GET` | `/api/sensors/history` | Historical lux series |
| `POST` | `/api/sky/analyze` | Upload & process night-sky image with OpenCV |
| `GET` | `/api/sky/history` | Saved sky image analysis records |
| `GET` | `/api/air-quality/current` | Live / cached / manual / unavailable AQI & PM2.5 |
| `POST` | `/api/air-quality/refresh` | Query configured AQI providers |
| `POST` | `/api/air-quality/manual` | Log a verified CPCB station reading |
| `GET` | `/api/astronomy/conditions` | Skyfield DE421 positions, Moon phase, twilights, timeline |
| `POST` | `/api/observations/plan` | Multi-source observation evaluation |
| `GET` | `/api/history/all` & `/export/csv` | Query & export historical SQLite tables |
| `GET` | `/api/reports/preview`, `/export/csv`, `/export/pdf` | Structured CSV & PDF reports |
| `GET/POST/PATCH/DELETE` | `/api/devices` | ESP32 device registry & status logs |
| `GET/PUT` | `/api/settings` | Persistent observer site & UI preferences |
| `WS` | `/ws/live` | Live WebSocket stream for incoming sensor telemetry |

---

## Running Tests

```powershell
pytest -v
```

---

## Known Limitations

- Official CPCB real-time API integration requires a personal `data.gov.in` API key (`CPCB_API_KEY`). Without a key or network connectivity, STELLARIS falls back transparently to cached records or manual station entry.
- Skyfield `de421.bsp` ephemeris covers years 1900–2050.
- Smartphone sky image analysis is uncalibrated and sensitive to camera exposure settings and urban skyglow.
