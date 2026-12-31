"""SQLite database engine, session factory, and initialization."""

from datetime import datetime, timezone
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker

from backend.config import get_settings

settings = get_settings()

connect_args = {"check_same_thread": False} if settings.stellaris_database_url.startswith("sqlite") else {}

engine = create_engine(
    settings.stellaris_database_url,
    connect_args=connect_args,
    echo=settings.stellaris_debug,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    """FastAPI dependency yielding a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Create tables if missing and seed default AppSettings row if absent."""
    from backend import models  # noqa: F401

    Base.metadata.create_all(bind=engine)

    if engine.dialect.name == "sqlite":
        sensor_columns = {column["name"] for column in inspect(engine).get_columns("sensor_readings")}
        if "source_tag" not in sensor_columns:
            with engine.begin() as connection:
                connection.execute(text("ALTER TABLE sensor_readings ADD COLUMN source_tag VARCHAR(64)"))

    db = SessionLocal()
    try:
        existing = db.query(models.AppSettings).first()
        if not existing:
            default_settings = models.AppSettings(
                location_name=settings.stellaris_default_location,
                latitude=settings.stellaris_default_lat,
                longitude=settings.stellaris_default_lon,
                elevation_m=settings.stellaris_default_elevation_m,
                timezone=settings.stellaris_default_timezone,
                date_format="YYYY-MM-DD",
                time_format="24h",
                lux_unit="lux",
                theme="dark",
                refresh_interval_sec=10,
                cpcb_city=settings.cpcb_default_city,
                updated_at=datetime.now(timezone.utc),
            )
            db.add(default_settings)
            db.commit()
    finally:
        db.close()
