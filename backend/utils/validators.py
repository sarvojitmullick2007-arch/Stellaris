"""Datetime, coordinate, and file validation helpers."""

from datetime import datetime, timezone, tzinfo
from typing import Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    """Ensure a datetime object is timezone-aware in UTC (SQLite returns naive datetimes)."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def parse_timezone(tz_name: str) -> tzinfo:
    if tz_name == "UTC":
        return timezone.utc
    try:
        return ZoneInfo(tz_name)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise ValueError(f"Unknown timezone '{tz_name}'. Choose an IANA zone such as Asia/Kolkata or UTC.") from exc


def site_utc(dt: Optional[datetime], zone: str) -> Optional[datetime]:
    """Interpret offset-free form inputs at the site. Explicit offsets take precedence."""
    if dt is None or dt.tzinfo is not None:
        return ensure_utc(dt)
    tz = parse_timezone(zone)
    local = dt.replace(tzinfo=tz)
    utc = local.astimezone(timezone.utc)
    if utc.astimezone(tz).replace(tzinfo=None) != dt:
        raise ValueError(f"This time does not exist in {zone} due to daylight saving.")
    if local.utcoffset() != local.replace(fold=1).utcoffset():
        raise ValueError(f"Ambiguous time in {zone}. Choose a different time or specify an offset.")
    return utc


def degrees_to_compass(azimuth_deg: float) -> str:
    """Convert azimuth in degrees [0, 360) to 16-point compass direction."""
    dirs = [
        "N", "NNE", "NE", "ENE",
        "E", "ESE", "SE", "SSE",
        "S", "SSW", "SW", "WSW",
        "W", "WNW", "NW", "NNW",
    ]
    idx = int(((azimuth_deg % 360.0) + 11.25) // 22.5) % 16
    return dirs[idx]
