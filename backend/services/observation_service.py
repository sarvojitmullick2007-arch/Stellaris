"""Observation Planner integrating sensor telemetry, AQI, OpenCV sky analysis, and Skyfield."""

from datetime import datetime, timezone
import json
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from backend.models import ObservationSummary, SkyImageAnalysis
from backend.schemas import ObservationPlanRequest
from backend.services.astronomy_service import compute_astronomy_conditions
from backend.services.air_quality_service import get_latest_cached_aqi
from backend.services.image_analysis_service import CONFIRMED_SKY
from backend.services.sensor_service import get_latest_sensor_state
from backend.utils.validators import ensure_utc, site_utc


def generate_observation_plan(
    db: Session,
    req: ObservationPlanRequest,
    default_location: str,
    default_lat: float,
    default_lon: float,
    default_elev: float,
    default_tz: str,
) -> Dict[str, Any]:
    """Synthesize real available data into transparent observation condition insights."""
    location = req.location or default_location
    lat = req.latitude if req.latitude is not None else default_lat
    lon = req.longitude if req.longitude is not None else default_lon
    elev = req.elevation_m if req.elevation_m is not None else default_elev
    tz = req.timezone or default_tz
    if (req.latitude is None) != (req.longitude is None):
        raise ValueError("Supply both latitude and longitude.")
    if not location.strip():
        raise ValueError("Enter a location name.")
    obs_time = site_utc(req.observation_time, tz) or datetime.now(timezone.utc)

    astro = compute_astronomy_conditions(
        latitude=lat,
        longitude=lon,
        elevation_m=elev,
        location_name=location,
        timezone_name=tz,
        observation_time=obs_time,
        target_object=req.target_object,
    )

    sensor_state = get_latest_sensor_state(db, include_simulated=False)
    # A custom site cannot inherit readings from an unrelated station.
    if (lat, lon) != (default_lat, default_lon) and sensor_state["reading"]:
        if (sensor_state["reading"].get("location") or "").casefold() != location.casefold():
            sensor_state = {"available": False, "reading": None, "connection_status": "awaiting_data"}
    latest_aqi = get_latest_cached_aqi(db, location)
    latest_sky = (db.query(SkyImageAnalysis)
                  .filter(SkyImageAnalysis.location == location, SkyImageAnalysis.saved_to_history.is_(True))
                  .order_by(SkyImageAnalysis.analyzed_at.desc()).first())

    factors: List[Dict[str, str]] = []
    data_sources: Dict[str, Any] = {}

    # 1. Target altitude & Solar twilight (calculated)
    target = astro.selected_object
    if not target.is_above_horizon:
        factors.append({
            "category": "Target Visibility",
            "status": "warning",
            "detail": f"Selected celestial object ({target.name}) is below the horizon ({target.altitude_deg:.1f}°).",
        })
    elif target.altitude_deg < 20.0:
        factors.append({
            "category": "Target Visibility",
            "status": "caution",
            "detail": f"{target.name} is low above the horizon ({target.altitude_deg:.1f}°), increasing atmospheric extinction.",
        })
    else:
        factors.append({
            "category": "Target Visibility",
            "status": "good",
            "detail": f"{target.name} is well placed at {target.altitude_deg:.1f}° altitude ({target.compass_dir}).",
        })

    sun_obj = next(o for o in astro.all_objects if o.name == "Sun")
    if astro.is_astronomical_night:
        factors.append({
            "category": "Sky Darkness (Solar)",
            "status": "good",
            "detail": f"Astronomical night active (Sun at {sun_obj.altitude_deg:.1f}°).",
        })
    elif sun_obj.altitude_deg < 0:
        factors.append({
            "category": "Sky Darkness (Solar)",
            "status": "caution",
            "detail": f"Twilight period (Sun at {sun_obj.altitude_deg:.1f}°; full astronomical darkness begins below -18°).",
        })
    else:
        factors.append({
            "category": "Sky Darkness (Solar)",
            "status": "warning",
            "detail": f"Daytime sky (Sun at {sun_obj.altitude_deg:.1f}° above horizon).",
        })
    data_sources["astronomy"] = astro.ephemeris_source

    # 2. Moonlight impact
    if astro.moon_altitude_deg > 0 and astro.moon_illumination_pct >= 50.0:
        factors.append({
            "category": "Lunar Interference",
            "status": "caution",
            "detail": (
                f"Moonlight may affect deep-sky observations ({astro.moon_phase_name}, "
                f"{astro.moon_illumination_pct:.0f}% illuminated at {astro.moon_altitude_deg:.1f}° altitude)."
            ),
        })
    elif astro.moon_altitude_deg > 0:
        factors.append({
            "category": "Lunar Interference",
            "status": "info",
            "detail": f"Moon is above horizon ({astro.moon_altitude_deg:.1f}°) with modest illumination ({astro.moon_illumination_pct:.0f}%).",
        })
    else:
        factors.append({
            "category": "Lunar Interference",
            "status": "good",
            "detail": f"Moon is below the horizon ({astro.moon_altitude_deg:.1f}°); minimal lunar glare.",
        })

    # 3. Ambient light sensor (TSL2591)
    ambient_lux: Optional[float] = None
    if sensor_state["connection_status"] == "connected" and sensor_state["reading"]["sensor_status"] == "ok":
        ambient_lux = float(sensor_state["reading"]["lux"])
        data_sources["ambient_light"] = (
            f"ESP32 + TSL2591 ({sensor_state['reading']['device_id']}, {sensor_state['connection_status']})"
        )
        if ambient_lux <= 1.0:
            factors.append({
                "category": "Ambient Light (TSL2591)",
                "status": "good",
                "detail": f"Low local ambient light recorded ({ambient_lux:.3f} lux).",
            })
        elif ambient_lux <= 15.0:
            factors.append({
                "category": "Ambient Light (TSL2591)",
                "status": "caution",
                "detail": f"Moderate local ambient light recorded ({ambient_lux:.2f} lux); stray light may reduce contrast.",
            })
        else:
            factors.append({
                "category": "Ambient Light (TSL2591)",
                "status": "warning",
                "detail": f"Elevated local ambient light recorded ({ambient_lux:.2f} lux).",
            })
    else:
        data_sources["ambient_light"] = "Unavailable (awaiting ESP32 connection)"
        factors.append({
            "category": "Ambient Light (TSL2591)",
            "status": "unavailable",
            "detail": "No current, valid ESP32 light reading.",
        })

    # 4. Air Quality (CPCB / Open-Meteo / Manual)
    aqi_val: Optional[float] = None
    pm25_val: Optional[float] = None
    if latest_aqi and latest_aqi.aqi is not None:
        aqi_val = float(latest_aqi.aqi)
        pm25_val = latest_aqi.pm25
        data_sources["air_quality"] = f"{latest_aqi.source_name} ({latest_aqi.data_mode})"
        pm_txt = f", PM2.5 {pm25_val:.1f} ug/m3" if pm25_val is not None else ""
        if aqi_val <= 100:
            factors.append({
                "category": "Air Quality (Environmental Indicator)",
                "status": "good",
                "detail": f"Air quality is {latest_aqi.aqi_category} (AQI {aqi_val:.0f}{pm_txt}); low particulate haze.",
            })
        elif aqi_val <= 200:
            factors.append({
                "category": "Air Quality (Environmental Indicator)",
                "status": "caution",
                "detail": f"Air quality is {latest_aqi.aqi_category} (AQI {aqi_val:.0f}{pm_txt}); particulate scattering may soften low-altitude views.",
            })
        else:
            factors.append({
                "category": "Air Quality (Environmental Indicator)",
                "status": "warning",
                "detail": f"Elevated particulate pollution ({latest_aqi.aqi_category}, AQI {aqi_val:.0f}{pm_txt}); not a direct cloud measurement, but aerosol haze can degrade transparency.",
            })
    else:
        data_sources["air_quality"] = "Unavailable"
        factors.append({
            "category": "Air Quality (Environmental Indicator)",
            "status": "unavailable",
            "detail": "Air-quality and PM2.5 data currently unavailable.",
        })

    # 5. Sky image analysis (OpenCV)
    cloud_pct: Optional[float] = None
    if latest_sky and latest_sky.cloud_method.startswith(CONFIRMED_SKY) and latest_sky.estimated_cloud_cover_pct is not None:
        cloud_pct = float(latest_sky.estimated_cloud_cover_pct)
        data_sources["sky_image"] = f"OpenCV Analysis (#{latest_sky.id}, {latest_sky.filename})"
        if cloud_pct <= 20.0:
            factors.append({
                "category": "Sky Image Analysis (Indicative)",
                "status": "good",
                "detail": f"Small diffuse bright mask ({cloud_pct:.1f}%). Cloud cover is unverified.",
            })
        elif cloud_pct <= 55.0:
            factors.append({
                "category": "Sky Image Analysis (Indicative)",
                "status": "caution",
                "detail": f"Partial diffuse bright mask ({cloud_pct:.1f}%). Cloud cover is unverified.",
            })
        else:
            factors.append({
                "category": "Sky Image Analysis (Indicative)",
                "status": "warning",
                "detail": f"Large diffuse bright mask ({cloud_pct:.1f}%). Cloud cover is unverified.",
            })
    else:
        data_sources["sky_image"] = "Unavailable"
        factors.append({
            "category": "Sky Image Analysis (Indicative)",
            "status": "unavailable",
            "detail": "No suitable confirmed night-sky image. Unverified frames are excluded.",
        })

    # Indicative Observation Index — only computed when target + at least 2 environmental/sky inputs exist
    available_env_inputs = sum(1 for v in (ambient_lux, aqi_val, cloud_pct) if v is not None)
    indicative_index: Optional[float] = None
    formula_doc = (
        "Indicative Estimate Formula (0-100, non-scientific): Weighted average of available normalized factors — "
        "Target Altitude (25%, peaks >=45°), Solar Darkness (25%, 100 when Sun <= -18°), "
        "Lunar Factor (15%, reduced when Moon > 0° and high illumination), "
        "Ambient Lux Factor (15%, <=1 lux = 100, >=50 lux = 0), "
        "AQI Indicator (10%, AQI 0 = 100, AQI >= 350 = 0), "
        "Image brightness mask (10%, 0% masked = 100, 100% masked = 0). "
        "Requires target calculation plus >= 2 environmental/image inputs; missing inputs are excluded and remaining weights renormalized."
    )

    if not target.is_above_horizon:
        assessment_label = "Target Below Horizon"
    elif available_env_inputs < 1:
        assessment_label = "Insufficient Environmental Data"
    else:
        weighted_parts: List[tuple[float, float]] = []
        # Target altitude subscore
        alt_score = min(100.0, max(0.0, (target.altitude_deg / 45.0) * 100.0))
        weighted_parts.append((0.25, alt_score))

        # Solar darkness subscore
        if sun_obj.altitude_deg <= -18.0:
            sun_score = 100.0
        elif sun_obj.altitude_deg >= 0.0:
            sun_score = 0.0
        else:
            sun_score = max(0.0, min(100.0, (-sun_obj.altitude_deg / 18.0) * 100.0))
        weighted_parts.append((0.25, sun_score))

        # Lunar subscore
        if astro.moon_altitude_deg <= 0.0:
            moon_score = 100.0
        else:
            moon_score = max(10.0, 100.0 - 0.85 * astro.moon_illumination_pct)
        weighted_parts.append((0.15, moon_score))

        if ambient_lux is not None:
            lux_score = max(0.0, min(100.0, 100.0 - (ambient_lux / 50.0) * 100.0))
            weighted_parts.append((0.15, lux_score))
        if aqi_val is not None:
            aqi_score = max(0.0, min(100.0, 100.0 - (aqi_val / 350.0) * 100.0))
            weighted_parts.append((0.10, aqi_score))
        if cloud_pct is not None:
            cloud_score = max(0.0, min(100.0, 100.0 - cloud_pct))
            weighted_parts.append((0.10, cloud_score))

        total_weight = sum(w for w, _ in weighted_parts)
        indicative_index = round(sum(w * s for w, s in weighted_parts) / total_weight, 1)

        if indicative_index >= 75:
            assessment_label = "Favorable (Indicative)"
        elif indicative_index >= 50:
            assessment_label = "Moderate / Mixed (Indicative)"
        else:
            assessment_label = "Challenging Conditions (Indicative)"

    if req.save_summary:
        record = ObservationSummary(
            location=location,
            latitude=lat,
            longitude=lon,
            target_object=target.name,
            observation_time=obs_time,
            ambient_lux=ambient_lux,
            aqi=aqi_val,
            pm25=pm25_val,
            cloud_cover_pct=cloud_pct,
            moon_illumination_pct=astro.moon_illumination_pct,
            moon_altitude_deg=astro.moon_altitude_deg,
            target_altitude_deg=target.altitude_deg,
            target_azimuth_deg=target.azimuth_deg,
            indicative_index=indicative_index,
            assessment_label=assessment_label,
            factors_json=json.dumps(factors),
            data_sources_json=json.dumps(data_sources),
        )
        db.add(record)
        db.commit()

    return {
        "location": location,
        "latitude": lat,
        "longitude": lon,
        "timezone": tz,
        "observation_time_utc": obs_time.isoformat(),
        "target_object": target.name,
        "assessment_label": assessment_label,
        "indicative_index": indicative_index,
        "is_indicative_estimate": True,
        "formula_documentation": formula_doc,
        "source_details": {
            "sensor": sensor_state,
            "air_quality": {"data_mode": "manual" if latest_aqi.data_mode == "manual" else "cached",
                            "recorded_at": ensure_utc(latest_aqi.recorded_at)} if latest_aqi else None,
            "sky": {"analyzed_at": ensure_utc(latest_sky.analyzed_at)} if latest_sky else None,
        },
        "metrics": {
            "ambient_lux": ambient_lux,
            "aqi": aqi_val,
            "pm25": pm25_val,
            "estimated_cloud_cover_pct": cloud_pct,
            "moon_phase": astro.moon_phase_name,
            "moon_illumination_pct": astro.moon_illumination_pct,
            "moon_altitude_deg": astro.moon_altitude_deg,
            "target_altitude_deg": target.altitude_deg,
            "target_azimuth_deg": target.azimuth_deg,
            "is_astronomical_night": astro.is_astronomical_night,
            "astronomical_twilight_end": astro.astronomical_twilight_end,
            "astronomical_twilight_start": astro.astronomical_twilight_start,
        },
        "factors": factors,
        "data_sources": data_sources,
        "astronomy": astro.model_dump(),
    }
