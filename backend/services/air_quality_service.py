"""Modular Air Quality service supporting CPCB API, Open-Meteo, manual logs, and cache."""

from abc import ABC, abstractmethod
from datetime import datetime, timezone
import json
import logging
from typing import Any, Dict, List, Optional, Tuple
import httpx
from sqlalchemy.orm import Session

from backend.config import get_settings
from backend.models import AirQualityReading
from backend.schemas import AirQualityOut, ManualAirQualityIn
from backend.utils.validators import ensure_utc

logger = logging.getLogger(__name__)


# Official Indian CPCB National AQI Breakpoints for PM2.5 and PM10 (ug/m3)
_PM25_BREAKPOINTS: List[Tuple[float, float, int, int, str]] = [
    (0.0, 30.0, 0, 50, "Good"),
    (30.0, 60.0, 51, 100, "Satisfactory"),
    (60.0, 90.0, 101, 200, "Moderate"),
    (90.0, 120.0, 201, 300, "Poor"),
    (120.0, 250.0, 301, 400, "Very Poor"),
    (250.0, 1000.0, 401, 500, "Severe"),
]

_PM10_BREAKPOINTS: List[Tuple[float, float, int, int, str]] = [
    (0.0, 50.0, 0, 50, "Good"),
    (50.0, 100.0, 51, 100, "Satisfactory"),
    (100.0, 250.0, 101, 200, "Moderate"),
    (250.0, 350.0, 201, 300, "Poor"),
    (350.0, 430.0, 301, 400, "Very Poor"),
    (430.0, 1500.0, 401, 500, "Severe"),
]


def classify_cpcb_aqi(aqi: Optional[float]) -> str:
    """Return official CPCB NAQI category label."""
    if aqi is None:
        return "Unavailable"
    if aqi <= 50:
        return "Good"
    if aqi <= 100:
        return "Satisfactory"
    if aqi <= 200:
        return "Moderate"
    if aqi <= 300:
        return "Poor"
    if aqi <= 400:
        return "Very Poor"
    return "Severe"


def _sub_index(conc: Optional[float], table: List[Tuple[float, float, int, int, str]]) -> Optional[float]:
    if conc is None or conc < 0:
        return None
    for c_lo, c_hi, i_lo, i_hi, _ in table:
        if conc <= c_hi:
            span = max(c_hi - c_lo, 1e-6)
            return round(((i_hi - i_lo) / span) * (conc - c_lo) + i_lo, 1)
    return 500.0


def compute_naqi_from_pm(pm25: Optional[float], pm10: Optional[float]) -> Optional[float]:
    """Compute indicative CPCB NAQI sub-index from PM2.5 and PM10 concentrations."""
    indices = [v for v in (_sub_index(pm25, _PM25_BREAKPOINTS), _sub_index(pm10, _PM10_BREAKPOINTS)) if v is not None]
    return max(indices) if indices else None


class AirQualityProvider(ABC):
    """Abstract interface for modular air-quality providers."""

    name: str

    @abstractmethod
    async def fetch(
        self,
        city: str,
        latitude: float,
        longitude: float,
    ) -> Optional[Dict[str, Any]]:
        """Return normalized reading dict or None if unavailable."""


class CPCBDataGovProvider(AirQualityProvider):
    """Official CPCB real-time AQI provider via data.gov.in API (requires CPCB_API_KEY)."""

    name = "CPCB (data.gov.in)"

    async def fetch(self, city: str, latitude: float, longitude: float) -> Optional[Dict[str, Any]]:
        cfg = get_settings()
        if not cfg.cpcb_api_key:
            return None

        url = f"https://api.data.gov.in/resource/{cfg.cpcb_resource_id}"
        params = {
            "api-key": cfg.cpcb_api_key,
            "format": "json",
            "limit": 50,
            "filters[city]": city,
        }
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(url, params=params)
                resp.raise_for_status()
                data = resp.json()
        except Exception as exc:
            logger.warning("CPCB data.gov.in fetch failed (%s)", type(exc).__name__)
            return None

        records = data.get("records") or []
        if not records:
            return None

        pm25_vals: List[float] = []
        pm10_vals: List[float] = []
        station_name = records[0].get("station") or f"CPCB {city}"
        last_update = records[0].get("last_update")

        for rec in records:
            pollutant = str(rec.get("pollutant_id", "")).upper()
            avg_val = rec.get("avg_value") or rec.get("pollutant_avg")
            try:
                numeric = float(avg_val)
            except (TypeError, ValueError):
                continue
            if pollutant == "PM2.5":
                pm25_vals.append(numeric)
            elif pollutant == "PM10":
                pm10_vals.append(numeric)

        pm25 = round(sum(pm25_vals) / len(pm25_vals), 2) if pm25_vals else None
        pm10 = round(sum(pm10_vals) / len(pm10_vals), 2) if pm10_vals else None
        aqi = compute_naqi_from_pm(pm25, pm10)
        if aqi is None and pm25 is None and pm10 is None:
            return None

        recorded_at = datetime.now(timezone.utc)
        if last_update:
            for fmt in ("%d-%m-%Y %H:%M:%S", "%Y-%m-%d %H:%M:%S"):
                try:
                    recorded_at = datetime.strptime(last_update, fmt).replace(tzinfo=timezone.utc)
                    break
                except ValueError:
                    pass

        return {
            "location": city,
            "station_name": station_name,
            "aqi": aqi,
            "aqi_category": classify_cpcb_aqi(aqi),
            "pm25": pm25,
            "pm10": pm10,
            "source_name": self.name,
            "data_mode": "live",
            "recorded_at": recorded_at,
            "raw_payload": json.dumps(records[:10]),
        }


class OpenMeteoAirQualityProvider(AirQualityProvider):
    """Public Open-Meteo Air Quality feed used when CPCB API key is not configured."""

    name = "Open-Meteo Air Quality (CPCB NAQI mapping)"

    async def fetch(self, city: str, latitude: float, longitude: float) -> Optional[Dict[str, Any]]:
        url = "https://air-quality-api.open-meteo.com/v1/air-quality"
        params = {
            "latitude": latitude,
            "longitude": longitude,
            "current": "pm10,pm2_5",
            "timezone": "UTC",
        }
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(url, params=params)
                resp.raise_for_status()
                payload = resp.json()
        except Exception as exc:
            logger.info("Open-Meteo air quality fetch unavailable: %s", exc)
            return None

        current = payload.get("current") or {}
        pm25 = current.get("pm2_5")
        pm10 = current.get("pm10")
        if pm25 is None and pm10 is None:
            return None

        pm25_f = round(float(pm25), 2) if pm25 is not None else None
        pm10_f = round(float(pm10), 2) if pm10 is not None else None
        aqi = compute_naqi_from_pm(pm25_f, pm10_f)
        time_str = current.get("time")
        recorded_at = datetime.now(timezone.utc)
        if time_str:
            try:
                recorded_at = datetime.fromisoformat(time_str).replace(tzinfo=timezone.utc)
            except ValueError:
                pass

        return {
            "location": city,
            "station_name": f"Coordinate Grid ({latitude:.2f}, {longitude:.2f})",
            "aqi": aqi,
            "aqi_category": classify_cpcb_aqi(aqi),
            "pm25": pm25_f,
            "pm10": pm10_f,
            "source_name": self.name,
            "data_mode": "live",
            "recorded_at": recorded_at,
            "raw_payload": json.dumps(payload),
        }


def _row_to_out(row: AirQualityReading, override_mode: Optional[str] = None, msg: Optional[str] = None) -> AirQualityOut:
    return AirQualityOut(
        id=row.id,
        location=row.location,
        station_name=row.station_name,
        aqi=row.aqi,
        aqi_category=row.aqi_category,
        pm25=row.pm25,
        pm10=row.pm10,
        source_name=row.source_name,
        data_mode=override_mode or row.data_mode,
        recorded_at=ensure_utc(row.recorded_at),
        status_message=msg,
    )


async def fetch_and_store_live_aqi(
    db: Session,
    city: str,
    latitude: float,
    longitude: float,
) -> AirQualityOut:
    """Try configured live providers in priority order; fall back transparently to cache or unavailable."""
    providers: List[AirQualityProvider] = [
        CPCBDataGovProvider(),
        OpenMeteoAirQualityProvider(),
    ]

    for provider in providers:
        try:
            result = await provider.fetch(city=city, latitude=latitude, longitude=longitude)
        except (httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError):
            logger.warning("Unavailable or invalid response from %s", provider.name)
            continue
        if result:
            row = AirQualityReading(**result)
            db.add(row)
            db.commit()
            db.refresh(row)
            return _row_to_out(
                row,
                msg=f"Retrieved live environmental data from {row.source_name}.",
            )

    cached = get_latest_cached_aqi(db, city)
    if cached:
        mode = "manual" if cached.data_mode == "manual" else "cached"
        return _row_to_out(
            cached,
            override_mode=mode,
            msg=(
                "Live CPCB/public AQI endpoint unreachable or API key not configured; "
                "displaying latest stored record."
            ),
        )

    return AirQualityOut(
        location=city,
        station_name=None,
        aqi=None,
        aqi_category="Unavailable",
        pm25=None,
        pm10=None,
        source_name="No connected provider",
        data_mode="unavailable",
        recorded_at=None,
        status_message=(
            "Air-quality data unavailable. Configure CPCB_API_KEY, connect to network for Open-Meteo, "
            "or log a verified local CPCB station reading manually."
        ),
    )


def get_latest_cached_aqi(db: Session, city: Optional[str] = None) -> Optional[AirQualityReading]:
    query = db.query(AirQualityReading)
    if city:
        city_match = (
            query.filter(AirQualityReading.location.ilike(f"%{city.split(',')[0].strip()}%"))
            .order_by(AirQualityReading.recorded_at.desc())
            .first()
        )
        return city_match
    return query.order_by(AirQualityReading.recorded_at.desc()).first()


def record_manual_aqi(db: Session, payload: ManualAirQualityIn) -> AirQualityOut:
    """Persist a user-entered CPCB station reading clearly labelled as manual."""
    recorded_at = ensure_utc(payload.recorded_at) or datetime.now(timezone.utc)
    row = AirQualityReading(
        location=payload.location.strip(),
        station_name=payload.station_name.strip() if payload.station_name else "Manual Station Entry",
        aqi=round(float(payload.aqi), 1),
        aqi_category=classify_cpcb_aqi(payload.aqi),
        pm25=round(float(payload.pm25), 2) if payload.pm25 is not None else None,
        pm10=round(float(payload.pm10), 2) if payload.pm10 is not None else None,
        source_name=payload.source_name.strip(),
        data_mode="manual",
        recorded_at=recorded_at,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _row_to_out(row, msg="Manual CPCB observation recorded.")


def get_aqi_history(
    db: Session,
    location: Optional[str] = None,
    limit: int = 100,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
) -> List[AirQualityReading]:
    query = db.query(AirQualityReading)
    if location:
        query = query.filter(AirQualityReading.location.ilike(f"%{location.split(',')[0].strip()}%"))
    if start_time:
        query = query.filter(AirQualityReading.recorded_at >= start_time)
    if end_time:
        query = query.filter(AirQualityReading.recorded_at <= end_time)
    rows = query.order_by(AirQualityReading.recorded_at.desc()).limit(limit).all()
    return list(reversed(rows))
