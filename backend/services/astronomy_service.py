"""Astronomical ephemeris and topocentric calculations powered by Skyfield (DE421)."""

from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Any, Dict, List, Optional, Tuple
from skyfield import almanac
from skyfield.api import Loader, wgs84

from backend.config import DATA_DIR
from backend.schemas import AstronomyConditionsOut, CelestialObjectInfo
from backend.utils.validators import degrees_to_compass, site_utc, parse_timezone

SUPPORTED_OBJECTS: Dict[str, str] = {
    "Sun": "sun",
    "Moon": "moon",
    "Mercury": "mercury",
    "Venus": "venus",
    "Mars": "mars",
    "Jupiter": "jupiter barycenter",
    "Saturn": "saturn barycenter",
    "Uranus": "uranus barycenter",
    "Neptune": "neptune barycenter",
}


@lru_cache(maxsize=1)
def _load_skyfield_assets():
    loader = Loader(str(DATA_DIR))
    ts = loader.timescale()
    eph = loader("de421.bsp")
    return ts, eph


def _moon_phase_name(angle_deg: float) -> str:
    """Classify Moon phase angle (0=New, 90=First Quarter, 180=Full, 270=Last Quarter)."""
    a = angle_deg % 360.0
    if a < 22.5 or a >= 337.5:
        return "New Moon"
    if a < 67.5:
        return "Waxing Crescent"
    if a < 112.5:
        return "First Quarter"
    if a < 157.5:
        return "Waxing Gibbous"
    if a < 202.5:
        return "Full Moon"
    if a < 247.5:
        return "Waning Gibbous"
    if a < 292.5:
        return "Last Quarter"
    return "Waning Crescent"


def _fmt_local(dt_utc: datetime, tz_name: str) -> str:
    tz = parse_timezone(tz_name)
    return dt_utc.astimezone(tz).isoformat()


def _find_rise_set_transit(
    ts,
    eph,
    observer,
    body_key: str,
    local_day_start_utc: datetime,
    tz_name: str,
) -> Tuple[Optional[str], Optional[str], Optional[str], Optional[float]]:
    """Calculate rise, set, and upper meridian transit over a 24h local day window."""
    t0 = ts.from_datetime(local_day_start_utc)
    t1 = ts.from_datetime(local_day_start_utc.astimezone(parse_timezone(tz_name)) + timedelta(days=1))
    body = eph[body_key]

    rise_iso: Optional[str] = None
    set_iso: Optional[str] = None
    transit_iso: Optional[str] = None
    transit_alt: Optional[float] = None

    try:
        times_r, ys_r = almanac.find_risings(observer, body, t0, t1)
        for ti, ok in zip(times_r, ys_r):
            if ok:
                rise_iso = _fmt_local(ti.utc_datetime().replace(tzinfo=timezone.utc), tz_name)
                break
    except Exception:
        pass

    try:
        times_s, ys_s = almanac.find_settings(observer, body, t0, t1)
        for ti, ok in zip(times_s, ys_s):
            if ok:
                set_iso = _fmt_local(ti.utc_datetime().replace(tzinfo=timezone.utc), tz_name)
                break
    except Exception:
        pass

    try:
        times_tr = almanac.find_transits(observer, body, t0, t1)
        if len(times_tr) > 0:
            ti = times_tr[0]
            transit_iso = _fmt_local(ti.utc_datetime().replace(tzinfo=timezone.utc), tz_name)
            alt, _, _ = observer.at(ti).observe(body).apparent().altaz()
            transit_alt = round(float(alt.degrees), 2)
    except Exception:
        pass

    return rise_iso, set_iso, transit_iso, transit_alt


def _find_twilight_events(
    ts,
    eph,
    topos,
    local_day_start_utc: datetime,
    tz_name: str,
) -> Dict[str, Optional[str]]:
    """Compute sunrise, sunset, civil, nautical, and astronomical twilight times."""
    t0 = ts.from_datetime(local_day_start_utc)
    t1 = ts.from_datetime(local_day_start_utc.astimezone(parse_timezone(tz_name)) + timedelta(days=1))

    result: Dict[str, Optional[str]] = {
        "sunrise": None,
        "sunset": None,
        "civil_twilight_start": None,
        "civil_twilight_end": None,
        "nautical_twilight_start": None,
        "nautical_twilight_end": None,
        "astronomical_twilight_start": None,
        "astronomical_twilight_end": None,
    }

    try:
        f_twilight = almanac.dark_twilight_day(eph, topos)
        times, states = almanac.find_discrete(t0, t1, f_twilight)
        prev_state = int(f_twilight(t0))
        for ti, new_state in zip(times, states):
            new_s = int(new_state)
            iso = _fmt_local(ti.utc_datetime().replace(tzinfo=timezone.utc), tz_name)
            if prev_state == 0 and new_s == 1 and result["astronomical_twilight_start"] is None:
                result["astronomical_twilight_start"] = iso
            elif prev_state == 1 and new_s == 2 and result["nautical_twilight_start"] is None:
                result["nautical_twilight_start"] = iso
            elif prev_state == 2 and new_s == 3 and result["civil_twilight_start"] is None:
                result["civil_twilight_start"] = iso
            elif prev_state == 3 and new_s == 4 and result["sunrise"] is None:
                result["sunrise"] = iso
            elif prev_state == 4 and new_s == 3 and result["sunset"] is None:
                result["sunset"] = iso
            elif prev_state == 3 and new_s == 2 and result["civil_twilight_end"] is None:
                result["civil_twilight_end"] = iso
            elif prev_state == 2 and new_s == 1 and result["nautical_twilight_end"] is None:
                result["nautical_twilight_end"] = iso
            elif prev_state == 1 and new_s == 0 and result["astronomical_twilight_end"] is None:
                result["astronomical_twilight_end"] = iso
            prev_state = new_s
    except Exception:
        pass

    return result


@lru_cache(maxsize=64)
def _compute_daily_almanac(
    lat_r: float,
    lon_r: float,
    elev_r: float,
    tz_name: str,
    day_start_iso: str,
) -> Dict[str, Any]:
    """Cache 24h rise/set/transit and twilight events for a given site and local date."""
    ts, eph = _load_skyfield_assets()
    local_day_start_utc = datetime.fromisoformat(day_start_iso)
    topos = wgs84.latlon(lat_r, lon_r, elevation_m=elev_r)
    observer = eph["earth"] + topos

    twilights = _find_twilight_events(ts, eph, topos, local_day_start_utc, tz_name)
    events_by_body: Dict[str, Tuple[Optional[str], Optional[str], Optional[str], Optional[float]]] = {}
    for name, body_key in SUPPORTED_OBJECTS.items():
        events_by_body[name] = _find_rise_set_transit(
            ts, eph, observer, body_key, local_day_start_utc, tz_name
        )

    return {"twilights": twilights, "events_by_body": events_by_body}


def compute_astronomy_conditions(
    latitude: float,
    longitude: float,
    elevation_m: float = 0.0,
    location_name: str = "Observer Site",
    timezone_name: str = "UTC",
    observation_time: Optional[datetime] = None,
    target_object: str = "Jupiter",
) -> AstronomyConditionsOut:
    """Calculate topocentric celestial positions, lunar phase, twilight, and timeline."""
    canonical_target = target_object.strip().title()
    if canonical_target not in SUPPORTED_OBJECTS:
        raise ValueError(
            f"Unsupported celestial object '{target_object}'. Choose from: {', '.join(SUPPORTED_OBJECTS.keys())}."
        )

    obs_utc = site_utc(observation_time, timezone_name) or datetime.now(timezone.utc)
    tz = parse_timezone(timezone_name)
    obs_local = obs_utc.astimezone(tz)
    local_midnight = obs_local.replace(hour=0, minute=0, second=0, microsecond=0)
    local_day_start_utc = local_midnight.astimezone(timezone.utc)

    ts, eph = _load_skyfield_assets()
    t = ts.from_datetime(obs_utc)
    topos = wgs84.latlon(latitude, longitude, elevation_m=elevation_m)
    observer = eph["earth"] + topos

    moon_phase_angle = float(almanac.moon_phase(eph, t).degrees)
    moon_illum_pct = round(float(almanac.fraction_illuminated(eph, "moon", t) * 100.0), 1)
    moon_phase_name = _moon_phase_name(moon_phase_angle)

    daily = _compute_daily_almanac(
        round(latitude, 4),
        round(longitude, 4),
        round(elevation_m, 1),
        timezone_name,
        local_day_start_utc.isoformat(),
    )
    twilights = daily["twilights"]
    events_by_body = daily["events_by_body"]

    all_objects: List[CelestialObjectInfo] = []
    selected_info: Optional[CelestialObjectInfo] = None

    obs_at_now = observer.at(t)
    for name, body_key in SUPPORTED_OBJECTS.items():
        body = eph[body_key]
        alt, az, distance = obs_at_now.observe(body).apparent().altaz()
        alt_deg = round(float(alt.degrees), 2)
        az_deg = round(float(az.degrees) % 360.0, 2)
        dist_au = round(float(distance.au), 5)
        above = alt_deg > 0.0

        rise_iso, set_iso, transit_iso, transit_alt = events_by_body[name]

        if rise_iso is None and set_iso is None:
            vis_note = "Always above horizon (circumpolar)" if above else "Remains below horizon for this 24h period"
        elif above:
            vis_note = f"Above horizon at {alt_deg:.1f}° ({degrees_to_compass(az_deg)})"
        else:
            vis_note = f"Below horizon ({alt_deg:.1f}°)"

        info = CelestialObjectInfo(
            name=name,
            altitude_deg=alt_deg,
            azimuth_deg=az_deg,
            compass_dir=degrees_to_compass(az_deg),
            distance_au=dist_au,
            is_above_horizon=above,
            rise_time=rise_iso,
            set_time=set_iso,
            transit_time=transit_iso,
            transit_altitude_deg=transit_alt,
            visibility_note=vis_note,
        )
        all_objects.append(info)
        if name == canonical_target:
            selected_info = info

    sun_info = next(o for o in all_objects if o.name == "Sun")
    moon_info = next(o for o in all_objects if o.name == "Moon")
    is_astro_night = sun_info.altitude_deg <= -18.0

    # Vectorized 24-hour hourly altitude timeline for selected object + Moon + Sun
    step_dts_utc = [local_day_start_utc + timedelta(hours=h) for h in range(0, 25)]
    t_vec = ts.from_datetimes(step_dts_utc)
    obs_vec = observer.at(t_vec)

    t_alts, t_azs, _ = obs_vec.observe(eph[SUPPORTED_OBJECTS[canonical_target]]).apparent().altaz()
    s_alts, _, _ = obs_vec.observe(eph["sun"]).apparent().altaz()
    m_alts, _, _ = obs_vec.observe(eph["moon"]).apparent().altaz()

    timeline: List[Dict[str, Any]] = []
    for idx, step_dt_utc in enumerate(step_dts_utc):
        step_local = step_dt_utc.astimezone(tz)
        timeline.append(
            {
                "hour_label": step_local.strftime("%H:%M"),
                "timestamp": step_local.isoformat(),
                "target_altitude_deg": round(float(t_alts.degrees[idx]), 2),
                "target_azimuth_deg": round(float(t_azs.degrees[idx]) % 360.0, 2),
                "sun_altitude_deg": round(float(s_alts.degrees[idx]), 2),
                "moon_altitude_deg": round(float(m_alts.degrees[idx]), 2),
            }
        )

    return AstronomyConditionsOut(
        location=location_name,
        latitude=round(latitude, 5),
        longitude=round(longitude, 5),
        elevation_m=round(elevation_m, 1),
        timezone=timezone_name,
        observation_time_utc=obs_utc.isoformat(),
        observation_time_local=obs_local.isoformat(),
        ephemeris_source="Skyfield DE421 JPL Ephemeris",
        moon_phase_angle_deg=round(moon_phase_angle, 2),
        moon_phase_name=moon_phase_name,
        moon_illumination_pct=moon_illum_pct,
        moon_altitude_deg=moon_info.altitude_deg,
        moon_azimuth_deg=moon_info.azimuth_deg,
        sunrise=twilights["sunrise"],
        sunset=twilights["sunset"],
        civil_twilight_start=twilights["civil_twilight_start"],
        civil_twilight_end=twilights["civil_twilight_end"],
        nautical_twilight_start=twilights["nautical_twilight_start"],
        nautical_twilight_end=twilights["nautical_twilight_end"],
        astronomical_twilight_start=twilights["astronomical_twilight_start"],
        astronomical_twilight_end=twilights["astronomical_twilight_end"],
        is_astronomical_night=is_astro_night,
        selected_object=selected_info,
        all_objects=all_objects,
        altitude_timeline=timeline,
    )
