"""SQLAlchemy ORM models for STELLARIS persistent storage."""

from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from backend.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Device(Base):
    """Registered ESP32 / TSL2591 hardware device."""

    __tablename__ = "devices"

    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(String(64), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False)
    sensor_type = Column(String(64), nullable=False, default="TSL2591")
    location = Column(String(160), nullable=True)
    firmware_version = Column(String(48), nullable=True)
    notes = Column(Text, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    last_seen_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)

    readings = relationship("SensorReading", back_populates="device", cascade="all, delete-orphan")
    status_logs = relationship("DeviceStatusLog", back_populates="device", cascade="all, delete-orphan")


class DeviceStatusLog(Base):
    """Historical device connection and health transitions."""

    __tablename__ = "device_status_logs"

    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(String(64), ForeignKey("devices.device_id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(32), nullable=False)
    details = Column(Text, nullable=True)
    recorded_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, index=True)

    device = relationship("Device", back_populates="status_logs")


class SensorReading(Base):
    """Ambient light intensity readings received from ESP32 + TSL2591."""

    __tablename__ = "sensor_readings"

    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(String(64), ForeignKey("devices.device_id", ondelete="CASCADE"), nullable=False, index=True)
    lux = Column(Float, nullable=False)
    ir_raw = Column(Integer, nullable=True)
    full_spectrum_raw = Column(Integer, nullable=True)
    visible_raw = Column(Integer, nullable=True)
    gain = Column(String(32), nullable=True)
    integration_time_ms = Column(Integer, nullable=True)
    sensor_status = Column(String(32), nullable=False, default="ok")
    location = Column(String(160), nullable=True)
    is_simulated = Column(Boolean, nullable=False, default=False, index=True)
    source_tag = Column(String(64), nullable=True, index=True)
    recorded_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, index=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)

    device = relationship("Device", back_populates="readings")


class AirQualityReading(Base):
    """CPCB / Open-Meteo / Manual air quality and particulate matter records."""

    __tablename__ = "air_quality_readings"

    id = Column(Integer, primary_key=True, index=True)
    location = Column(String(160), nullable=False, index=True)
    station_name = Column(String(200), nullable=True)
    aqi = Column(Float, nullable=True)
    aqi_category = Column(String(48), nullable=False, default="Unavailable")
    pm25 = Column(Float, nullable=True)
    pm10 = Column(Float, nullable=True)
    source_name = Column(String(120), nullable=False)
    data_mode = Column(String(32), nullable=False, default="unavailable")  # live | cached | manual | unavailable
    raw_payload = Column(Text, nullable=True)
    recorded_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, index=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class SkyImageAnalysis(Base):
    """Uploaded night-sky photograph and OpenCV processing metrics."""

    __tablename__ = "sky_image_analyses"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String(255), nullable=False)
    original_path = Column(String(512), nullable=False)
    processed_path = Column(String(512), nullable=False)
    location = Column(String(160), nullable=True)
    image_width = Column(Integer, nullable=False)
    image_height = Column(Integer, nullable=False)
    mean_brightness = Column(Float, nullable=False)
    brightness_pct = Column(Float, nullable=False)
    rms_contrast = Column(Float, nullable=False)
    laplacian_sharpness = Column(Float, nullable=False)
    estimated_cloud_cover_pct = Column(Float, nullable=True)
    cloud_method = Column(String(160), nullable=False)
    bright_point_candidates = Column(Integer, nullable=False, default=0)
    analysis_status = Column(String(32), nullable=False, default="completed")
    notes = Column(Text, nullable=True)
    saved_to_history = Column(Boolean, nullable=False, default=True)
    analyzed_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, index=True)


class AstronomyRecord(Base):
    """Stored Skyfield astronomical calculation snapshots."""

    __tablename__ = "astronomy_records"

    id = Column(Integer, primary_key=True, index=True)
    location = Column(String(160), nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    target_object = Column(String(64), nullable=False)
    observation_time = Column(DateTime(timezone=True), nullable=False, index=True)
    altitude_deg = Column(Float, nullable=False)
    azimuth_deg = Column(Float, nullable=False)
    distance_au = Column(Float, nullable=True)
    moon_phase_name = Column(String(64), nullable=False)
    moon_illumination_pct = Column(Float, nullable=False)
    sunrise_iso = Column(String(64), nullable=True)
    sunset_iso = Column(String(64), nullable=True)
    astro_twilight_end_iso = Column(String(64), nullable=True)
    astro_twilight_start_iso = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class ObservationSummary(Base):
    """Integrated multi-source observation planning records."""

    __tablename__ = "observation_summaries"

    id = Column(Integer, primary_key=True, index=True)
    location = Column(String(160), nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    target_object = Column(String(64), nullable=False)
    observation_time = Column(DateTime(timezone=True), nullable=False, index=True)
    ambient_lux = Column(Float, nullable=True)
    aqi = Column(Float, nullable=True)
    pm25 = Column(Float, nullable=True)
    cloud_cover_pct = Column(Float, nullable=True)
    moon_illumination_pct = Column(Float, nullable=True)
    moon_altitude_deg = Column(Float, nullable=True)
    target_altitude_deg = Column(Float, nullable=True)
    target_azimuth_deg = Column(Float, nullable=True)
    indicative_index = Column(Float, nullable=True)
    assessment_label = Column(String(64), nullable=False)
    factors_json = Column(Text, nullable=False)
    data_sources_json = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class AppSettings(Base):
    """Persistent user preferences and default observing site configuration."""

    __tablename__ = "app_settings"

    id = Column(Integer, primary_key=True, index=True)
    location_name = Column(String(160), nullable=False, default="Bengaluru, India")
    latitude = Column(Float, nullable=False, default=12.9716)
    longitude = Column(Float, nullable=False, default=77.5946)
    elevation_m = Column(Float, nullable=False, default=920.0)
    timezone = Column(String(64), nullable=False, default="Asia/Kolkata")
    date_format = Column(String(32), nullable=False, default="YYYY-MM-DD")
    time_format = Column(String(16), nullable=False, default="24h")
    lux_unit = Column(String(16), nullable=False, default="lux")
    theme = Column(String(16), nullable=False, default="dark")
    refresh_interval_sec = Column(Integer, nullable=False, default=10)
    cpcb_city = Column(String(120), nullable=False, default="Bengaluru")
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class EmailOtpCode(Base):
    """Hashed one-time verification codes for simple email-based authentication."""

    __tablename__ = "email_otp_codes"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), nullable=False, index=True)
    code_hash = Column(String(128), nullable=False)
    salt = Column(String(64), nullable=False)
    attempts = Column(Integer, nullable=False, default=0)
    consumed = Column(Boolean, nullable=False, default=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, index=True)


class AuthSession(Base):
    """Persistent authenticated user sessions issued after email verification."""

    __tablename__ = "auth_sessions"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), nullable=False, index=True)
    token_jti = Column(String(64), unique=True, nullable=False, index=True)
    provider = Column(String(32), nullable=False, default="local_otp")
    revoked = Column(Boolean, nullable=False, default=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
