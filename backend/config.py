"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
DATA_DIR = BASE_DIR / "data"
UPLOADS_DIR = DATA_DIR / "uploads"
PROCESSED_DIR = DATA_DIR / "processed"


class Settings(BaseSettings):
    """Typed configuration for STELLARIS."""

    stellaris_app_name: str = "STELLARIS"
    stellaris_host: str = "0.0.0.0"
    stellaris_port: int = 8000
    stellaris_debug: bool = False
    stellaris_database_url: str = f"sqlite:///{(DATA_DIR / 'stellaris.db').as_posix()}"

    stellaris_default_location: str = "Bengaluru, India"
    stellaris_default_lat: float = 12.9716
    stellaris_default_lon: float = 77.5946
    stellaris_default_elevation_m: float = 920.0
    stellaris_default_timezone: str = "Asia/Kolkata"

    stellaris_sensor_offline_seconds: int = 120

    cpcb_api_key: str = ""
    cpcb_resource_id: str = "3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69"
    cpcb_default_city: str = "Bengaluru"

    # Authentication (optional Supabase Auth or SMTP email delivery)
    stellaris_jwt_secret: str = "stellaris-local-dev-secret-change-in-production-32b"
    stellaris_otp_expiry_minutes: int = 10
    stellaris_session_days: int = 7

    supabase_url: str = ""
    supabase_anon_key: str = ""

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_email: str = "no-reply@stellaris.local"
    smtp_use_tls: bool = True

    stellaris_cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000"

    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.stellaris_cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return cached settings instance and ensure data directories exist."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    return Settings()
