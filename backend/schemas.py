"""Pydantic request and response schemas for STELLARIS APIs."""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, field_validator, model_validator


# --- Devices ---
class DeviceCreate(BaseModel):
    device_id: str = Field(..., min_length=2, max_length=64, pattern=r"^[A-Za-z0-9_\-]+$")
    name: str = Field(..., min_length=2, max_length=120)
    sensor_type: str = Field(default="TSL2591", max_length=64)
    location: Optional[str] = Field(default=None, max_length=160)
    firmware_version: Optional[str] = Field(default=None, max_length=48)
    notes: Optional[str] = Field(default=None, max_length=500)


class DeviceUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    location: Optional[str] = Field(default=None, max_length=160)
    firmware_version: Optional[str] = Field(default=None, max_length=48)
    notes: Optional[str] = Field(default=None, max_length=500)
    is_active: Optional[bool] = None


class DeviceOut(BaseModel):
    id: int
    device_id: str
    name: str
    sensor_type: str
    location: Optional[str]
    firmware_version: Optional[str]
    notes: Optional[str]
    is_active: bool
    connection_status: str
    last_seen_at: Optional[datetime]
    created_at: datetime
    latest_lux: Optional[float] = None
    latest_sensor_status: Optional[str] = None

    model_config = {"from_attributes": True}


# --- Sensors ---
class SensorReadingIn(BaseModel):
    device_id: str = Field(..., min_length=2, max_length=64)
    lux: float = Field(..., ge=0.0, le=120000.0)
    ir_raw: Optional[int] = Field(default=None, ge=0)
    full_spectrum_raw: Optional[int] = Field(default=None, ge=0)
    visible_raw: Optional[int] = Field(default=None, ge=0)
    gain: Optional[str] = Field(default=None, max_length=32)
    integration_time_ms: Optional[int] = Field(default=None, ge=100, le=1000)
    sensor_status: str = Field(default="ok", max_length=32)
    location: Optional[str] = Field(default=None, max_length=160)
    timestamp: Optional[datetime] = None
    is_simulated: bool = False

    @model_validator(mode="after")
    def validate_packet(self):
        from backend.utils.validators import ensure_utc
        if self.sensor_status == "demo" and not self.is_simulated:
            raise ValueError("Demo packets must be marked simulated.")
        if self.timestamp and ensure_utc(self.timestamp) > datetime.now(timezone.utc) + timedelta(seconds=30):
            raise ValueError("Sensor timestamp is in the future. Check the device clock.")
        return self

    @field_validator("sensor_status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        allowed = {"ok", "saturated", "low_signal", "error", "demo"}
        cleaned = v.strip().lower()
        if cleaned not in allowed:
            raise ValueError("Unsupported sensor status")
        return cleaned


class SensorReadingOut(BaseModel):
    id: int
    device_id: str
    lux: float
    ir_raw: Optional[int]
    full_spectrum_raw: Optional[int]
    visible_raw: Optional[int]
    gain: Optional[str]
    integration_time_ms: Optional[int]
    sensor_status: str
    location: Optional[str]
    is_simulated: bool
    source_tag: Optional[str] = None
    recorded_at: datetime

    model_config = {"from_attributes": True}


class SensorHeartbeatIn(BaseModel):
    device_id: str = Field(..., min_length=2, max_length=64)
    signal_high: bool
    location: Optional[str] = Field(default=None, max_length=160)


# --- Air Quality ---
class ManualAirQualityIn(BaseModel):
    location: str = Field(..., min_length=2, max_length=160)
    station_name: Optional[str] = Field(default="Manual CPCB Station Log", max_length=200)
    aqi: float = Field(..., ge=0.0, le=500.0)
    pm25: Optional[float] = Field(default=None, ge=0.0, le=1500.0)
    pm10: Optional[float] = Field(default=None, ge=0.0, le=2000.0)
    source_name: str = Field(default="Manual Entry (CPCB NAQI)", max_length=120)
    recorded_at: Optional[datetime] = None


class AirQualityOut(BaseModel):
    id: Optional[int] = None
    location: str
    station_name: Optional[str] = None
    aqi: Optional[float] = None
    aqi_category: str
    pm25: Optional[float] = None
    pm10: Optional[float] = None
    source_name: str
    data_mode: str
    recorded_at: Optional[datetime] = None
    status_message: Optional[str] = None


# --- Sky Analysis ---
class SkyAnalysisOut(BaseModel):
    id: int
    filename: str
    original_url: str
    processed_url: str
    location: Optional[str]
    image_width: int
    image_height: int
    mean_brightness: float
    brightness_pct: float
    rms_contrast: float
    laplacian_sharpness: float
    estimated_cloud_cover_pct: Optional[float]
    cloud_method: str
    bright_point_candidates: int
    analysis_status: str
    notes: Optional[str]
    saved_to_history: bool
    analyzed_at: datetime
    caveats: List[str] = []


# --- Astronomy ---
class CelestialObjectInfo(BaseModel):
    name: str
    altitude_deg: float
    azimuth_deg: float
    compass_dir: str
    distance_au: Optional[float]
    is_above_horizon: bool
    rise_time: Optional[str]
    set_time: Optional[str]
    transit_time: Optional[str]
    transit_altitude_deg: Optional[float]
    visibility_note: str


class AstronomyConditionsOut(BaseModel):
    location: str
    latitude: float
    longitude: float
    elevation_m: float
    timezone: str
    observation_time_utc: str
    observation_time_local: str
    ephemeris_source: str
    moon_phase_angle_deg: float
    moon_phase_name: str
    moon_illumination_pct: float
    moon_altitude_deg: float
    moon_azimuth_deg: float
    sunrise: Optional[str]
    sunset: Optional[str]
    civil_twilight_start: Optional[str]
    civil_twilight_end: Optional[str]
    nautical_twilight_start: Optional[str]
    nautical_twilight_end: Optional[str]
    astronomical_twilight_start: Optional[str]
    astronomical_twilight_end: Optional[str]
    is_astronomical_night: bool
    selected_object: CelestialObjectInfo
    all_objects: List[CelestialObjectInfo]
    altitude_timeline: List[Dict[str, Any]]


# --- Observation Planner ---
class ObservationPlanRequest(BaseModel):
    location: Optional[str] = Field(default=None, min_length=1, max_length=160)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    elevation_m: Optional[float] = Field(default=None, ge=-500.0, le=9000.0)
    timezone: Optional[str] = None
    observation_time: Optional[datetime] = None
    target_object: str = "Jupiter"
    save_summary: bool = False


# --- Settings ---
class AppSettingsOut(BaseModel):
    location_name: str
    latitude: float
    longitude: float
    elevation_m: float
    timezone: str
    date_format: str
    time_format: str
    lux_unit: str
    theme: str
    refresh_interval_sec: int
    cpcb_city: str
    updated_at: datetime

    model_config = {"from_attributes": True}


class AppSettingsUpdate(BaseModel):
    location_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    elevation_m: Optional[float] = Field(default=None, ge=-500.0, le=9000.0)
    timezone: Optional[str] = Field(default=None, min_length=1, max_length=64)

    @field_validator("timezone")
    @classmethod
    def valid_timezone(cls, value):
        from backend.utils.validators import parse_timezone
        if value is not None:
            parse_timezone(value)
        return value

    date_format: Optional[str] = Field(default=None, max_length=32)
    time_format: Optional[str] = Field(default=None, pattern=r"^(12h|24h)$")
    lux_unit: Optional[str] = Field(default=None, max_length=16)
    theme: Optional[str] = Field(default=None, pattern=r"^(dark|twilight)$")
    refresh_interval_sec: Optional[int] = Field(default=None, ge=2, le=300)
    cpcb_city: Optional[str] = Field(default=None, min_length=2, max_length=120)


# --- Email Authentication ---
class AuthEmailRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)

    @field_validator("email")
    @classmethod
    def validate_email_addr(cls, v: str) -> str:
        import re

        cleaned = v.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", cleaned):
            raise ValueError("Please enter a valid email address.")
        return cleaned


class AuthVerifyRequest(AuthEmailRequest):
    code: str = Field(..., min_length=4, max_length=12, pattern=r"^\d{4,12}$")


class AuthUserOut(BaseModel):
    email: str
    provider: str
    session_expires_at: str
