"""Hourly dark-sky ranking using the startup classifier and local DE421."""
from datetime import datetime, timedelta, timezone
from statistics import mean
from math import isfinite, sin, radians
from threading import Lock
import httpx
from fastapi import HTTPException
from skyfield import almanac
from skyfield.api import wgs84

from backend.models import AppSettings
from backend.config import get_settings
from backend.services.sensor_service import HEARTBEATS, get_latest_sensor_state
from backend.services.astronomy_service import _load_skyfield_assets
from backend.prediction_schemas import PredictionRequest
from backend.utils.validators import parse_timezone

UTC = timezone.utc
pending = set()
lock = Lock()
WEATHER = "cloud_cover,visibility,relative_humidity_2m,precipitation_probability"
AIR = "us_aqi,pm2_5,pm10"


def context(db, device, simulated, now):
    ttl = get_settings().stellaris_sensor_offline_seconds
    beat = HEARTBEATS.get(device)
    fresh = beat and 0 <= (now - beat[0]).total_seconds() <= ttl
    state = get_latest_sensor_state(db, device)
    reading = state.get("reading")
    lux = None
    if reading and not reading["is_simulated"] and reading["sensor_status"] not in ("error", "saturated") and state["age_seconds"] <= ttl:
        lux = reading["lux"]
    if lux is None and not (simulated and fresh):
        raise HTTPException(409, "Refresh Live Readings or reconnect the sensor.")
    return dict(lux=lux, ldr=("HIGH" if beat[1] else "LOW") if fresh else None)


def fetch(client, url, params, fields):
    response = client.get(url, params={**params, "hourly": fields})
    response.raise_for_status()
    data = response.json()["hourly"]
    rows = {}
    for i, stamp in enumerate(data["time"]):
        row = {}
        for key in fields.split(","):
            values = data.get(key) or []
            value = values[i] if i < len(values) else None
            if isinstance(value, (float, int)) and isfinite(value) and value >= 0:
                if key in WEATHER.split(",") and key != "visibility" and value > 100:
                    continue
                row[key] = value / 1000 if key == "visibility" else value
        rows[stamp] = row
    return rows


def sky(site, times, end):
    ts, eph = _load_skyfield_assets()
    place = wgs84.latlon(site.latitude, site.longitude, elevation_m=site.elevation_m or 0)
    t = ts.from_datetimes(times)
    observer = (eph["earth"] + place).at(t)
    moon = observer.observe(eph["moon"]).apparent().altaz()[0].degrees
    light = almanac.fraction_illuminated(eph, "moon", t)
    sun = observer.observe(eph["sun"]).apparent().altaz()[0].degrees
    events = []
    for fn, names in [
        (almanac.dark_twilight_day(eph, place), {0: "night", 1: "astronomical twilight", 2: "nautical twilight", 3: "civil twilight", 4: "day"}),
        (almanac.risings_and_settings(eph, eph["moon"], place, radius_degrees=0.25), {0: "moonset", 1: "moonrise"}),
    ]:
        changes, states = almanac.find_discrete(t[0], ts.from_datetime(end), fn)
        previous = int(fn(t[0]))
        for when, state in zip(changes.utc_datetime(), states):
            name = "sunset" if previous == 4 else "sunrise" if state == 4 else names[state]
            events.append(dict(time=when, event=name))
            previous = state
    return [dict(moon_altitude=float(a), illumination=float(b*100), sun=float(c))
            for a,b,c in zip(moon,light,sun)], sorted(events, key=lambda e:e["time"])


def score(row, model):
    if not all(k in row for k in WEATHER.split(",")):
        return None
    moon = row["illumination"] / 100 * max(0, sin(radians(row["moon_altitude"])))
    factors = [(32, 1-row["cloud_cover"]/100), (16, min(1,row["visibility"]/15)),
               (10, 1-row["relative_humidity_2m"]/100), (14, 1-row["precipitation_probability"]/100),
               (12, 1-moon)]
    for field, limit in [("pm2_5",60), ("pm10",120)]:
        if field in row:
            factors.append((4, max(0,1-row[field]/limit)))
    if model:
        factors.append((8, {"Good":1,"Moderate":0.5,"Poor":0}[model["predicted_label"]]))
    return round(100*sum(w*v for w,v in factors)/sum(w for w,v in factors)) if row["dark"] else 0


def forecast(db, predictor, device, simulated):
    site = db.query(AppSettings).first()
    try:
        if not site or not (-90 <= site.latitude <= 90 and -180 <= site.longitude <= 180):
            raise ValueError()
        zone = parse_timezone(site.timezone)
    except (ValueError, TypeError):
        raise HTTPException(422, "Check coordinates and time zone in Settings.")
    now = datetime.now(UTC)
    context(db, device, simulated, now)
    midnight = now.astimezone(zone).replace(hour=0,minute=0,second=0,microsecond=0)
    end = (midnight + timedelta(days=3)).astimezone(UTC)
    params = dict(latitude=round(site.latitude,2), longitude=round(site.longitude,2),
                  timezone=site.timezone, timeformat="unixtime", forecast_days=3)
    notes = ["Hourly weather estimates. Scores are rankings, not probabilities. Only full astronomical night qualifies."]
    with httpx.Client(timeout=8) as client:
        try:
            weather = fetch(client,"https://api.open-meteo.com/v1/forecast",params,WEATHER)
        except (httpx.HTTPError,ValueError,KeyError,TypeError):
            raise HTTPException(502,"Hourly weather unavailable. Try again later.")
        try:
            air = fetch(client,"https://air-quality-api.open-meteo.com/v1/air-quality",params,AIR)
        except (httpx.HTTPError,ValueError,KeyError,TypeError):
            air = {}
    if not air:
        notes.append("Air quality unavailable. Missing factors are omitted.")
    models = {}
    for day in range(3):
        start = midnight + timedelta(days=day)
        stop = start + timedelta(days=1)
        daily = [v for k,v in weather.items() if start.timestamp() <= k < stop.timestamp()]
        if not daily or len(daily)*3600 != stop.timestamp()-start.timestamp():
            continue
        try:
            features = PredictionRequest(cloudcover=mean(r["cloud_cover"] for r in daily),
                visibility=mean(r["visibility"] for r in daily), humidity=mean(r["relative_humidity_2m"] for r in daily))
            models[str(start.date())] = predictor.predict(features).model_dump()
        except (KeyError,ValueError,RuntimeError,AttributeError):
            continue
    if len(models)<3:
        notes.append("Daily ML unavailable for one or more days. Those scores use hourly factors alone.")
    if any(m["atypical_features"] for m in models.values()):
        notes.append("Some daily inputs fall outside typical training conditions.")
    now = datetime.now(UTC)
    hour = timedelta(hours=1)
    first = now.astimezone(zone).replace(minute=0,second=0,microsecond=0).astimezone(UTC)
    times = [first + hour*i for i in range(1, int((end-first)/hour))]
    positions, events = sky(site,[now]+times+[end],end)
    def conditions(at):
        key = int(at.timestamp())
        return {**weather.get(key,{}), **air.get(key,{})}
    rows = []
    for i, at in enumerate(times,1):
        local = at.astimezone(zone)
        model = models.get(str(local.date()))
        dark = max(positions[i]["sun"],positions[i+1]["sun"]) < -18 and not any(
            at < e["time"] < at+hour and e["event"] in ("night","astronomical twilight") for e in events)
        row = dict(start=local,end=(at+hour).astimezone(zone),dark=dark,**positions[i],**conditions(at))
        row["score"] = score(row,model)
        row["classification"] = model["predicted_label"] if model else None
        rows.append(row)
    if not any(r["score"] is not None for r in rows):
        raise HTTPException(502,"No complete hourly forecasts available.")
    generated = datetime.now(UTC)
    current = {**conditions(first),**positions[0],**context(db,device,simulated,generated), "time":generated.astimezone(zone)}
    picks = sorted([r for r in rows if r["start"]>generated and (r["score"] or 0)>=60
                    and r.get("us_aqi",0)<=150 and r["cloud_cover"]<60 and r["precipitation_probability"]<50 and r["visibility"]>=5],
                   key=lambda r:-r["score"])[:3]
    for r in picks:
        r["quality"] = "Excellent" if r["score"]>=85 else "Good" if r["score"]>=70 else "Fair"
        r["explanation"] = (f"Full astronomical darkness with {r['cloud_cover']:.0f}% cloud, "
            f"{r['visibility']:.1f} km visibility and {r['precipitation_probability']:.0f}% precipitation risk. "
            + ("Moon below horizon at start." if r["moon_altitude"]<0 else f"Moon {r['illumination']:.0f}% lit at {r['moon_altitude']:.0f} degrees."))
    best = picks[0] if picks else None
    return dict(location=site.location_name,timezone=site.timezone,current_conditions=current,
        best_window=best, alternative_windows=picks[1:], hourly_forecast=rows, events=events,
        suitability_score=best["score"] if best else None,model_prediction=models,
        explanation=best["explanation"] if best else "No favorable one-hour window found.",
        data_sources=["Open-Meteo weather","Skyfield DE421"] + (["Open-Meteo air quality"] if air else []) + (["TFLite"] if models else []),
        generated_at=generated, limitations=notes)
