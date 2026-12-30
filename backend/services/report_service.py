"""CSV and ReportLab PDF generation from actual stored STELLARIS SQLite data."""

import csv
from xml.sax.saxutils import escape
from datetime import datetime, timezone
import io
from typing import Any, Dict, List, Optional
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from backend.models import AirQualityReading, ObservationSummary, SensorReading, SkyImageAnalysis
from backend.services.astronomy_service import compute_astronomy_conditions
from backend.utils.validators import ensure_utc


def collect_report_data(
    db: Session,
    location: str,
    latitude: float,
    longitude: float,
    elevation_m: float,
    timezone_name: str,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    include_sensors: bool = True,
    include_air_quality: bool = True,
    include_sky_images: bool = True,
    include_astronomy: bool = True,
) -> Dict[str, Any]:
    """Query actual stored database records within the requested range."""
    sensor_rows: List[SensorReading] = []
    if include_sensors:
        q = db.query(SensorReading).filter(SensorReading.is_simulated.is_(False))
        if start_time:
            q = q.filter(SensorReading.recorded_at >= start_time)
        if end_time:
            q = q.filter(SensorReading.recorded_at <= end_time)
        sensor_rows = q.order_by(SensorReading.recorded_at.desc()).limit(250).all()

    aqi_rows: List[AirQualityReading] = []
    if include_air_quality:
        q = db.query(AirQualityReading)
        if start_time:
            q = q.filter(AirQualityReading.recorded_at >= start_time)
        if end_time:
            q = q.filter(AirQualityReading.recorded_at <= end_time)
        aqi_rows = q.order_by(AirQualityReading.recorded_at.desc()).limit(100).all()

    sky_rows: List[SkyImageAnalysis] = []
    if include_sky_images:
        q = db.query(SkyImageAnalysis).filter(SkyImageAnalysis.saved_to_history.is_(True))
        if start_time:
            q = q.filter(SkyImageAnalysis.analyzed_at >= start_time)
        if end_time:
            q = q.filter(SkyImageAnalysis.analyzed_at <= end_time)
        sky_rows = q.order_by(SkyImageAnalysis.analyzed_at.desc()).limit(50).all()

    obs_q = db.query(ObservationSummary)
    if start_time:
        obs_q = obs_q.filter(ObservationSummary.observation_time >= start_time)
    if end_time:
        obs_q = obs_q.filter(ObservationSummary.observation_time <= end_time)
    obs_rows = obs_q.order_by(ObservationSummary.created_at.desc()).limit(20).all()

    astro_snapshot = None
    if include_astronomy:
        astro_snapshot = compute_astronomy_conditions(
            latitude=latitude,
            longitude=longitude,
            elevation_m=elevation_m,
            location_name=location,
            timezone_name=timezone_name,
            target_object="Jupiter",
            observation_time=end_time or start_time,
        ).model_dump()

    return {
        "title": f"STELLARIS Observation & Environmental Report — {location}",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "location": location,
        "coordinates": {"latitude": latitude, "longitude": longitude, "elevation_m": elevation_m},
        "timezone": timezone_name,
        "date_range": {
            "start": start_time.isoformat() if start_time else "All stored records",
            "end": end_time.isoformat() if end_time else "Present",
        },
        "included": {
            "sensor_readings": include_sensors,
            "air_quality_records": include_air_quality,
            "sky_analyses": include_sky_images,
            "astronomy": include_astronomy,
        },
        "summary_counts": {
            "sensor_readings": len(sensor_rows),
            "air_quality_records": len(aqi_rows),
            "sky_analyses": len(sky_rows),
            "observation_summaries": len(obs_rows),
        },
        "sensor_readings": [
            {
                "id": r.id,
                "device_id": r.device_id,
                "lux": r.lux,
                "sensor_status": r.sensor_status,
                "recorded_at": ensure_utc(r.recorded_at).isoformat(),
            }
            for r in sensor_rows
        ],
        "air_quality_records": [
            {
                "id": r.id,
                "location": r.location,
                "station_name": r.station_name,
                "aqi": r.aqi,
                "aqi_category": r.aqi_category,
                "pm25": r.pm25,
                "pm10": r.pm10,
                "source_name": r.source_name,
                "data_mode": r.data_mode,
                "recorded_at": ensure_utc(r.recorded_at).isoformat(),
            }
            for r in aqi_rows
        ],
        "sky_analyses": [
            {
                "id": r.id,
                "filename": r.filename,
                "brightness_pct": r.brightness_pct,
                "rms_contrast": r.rms_contrast,
                "estimated_cloud_cover_pct": r.estimated_cloud_cover_pct,
                "bright_point_candidates": r.bright_point_candidates,
                "analyzed_at": ensure_utc(r.analyzed_at).isoformat(),
            }
            for r in sky_rows
        ],
        "observation_summaries": [
            {
                "id": r.id,
                "target_object": r.target_object,
                "assessment_label": r.assessment_label,
                "indicative_index": r.indicative_index,
                "observation_time": ensure_utc(r.observation_time).isoformat(),
            }
            for r in obs_rows
        ],
        "astronomy": astro_snapshot,
    }


def render_report_csv(report: Dict[str, Any]) -> str:
    """Render report sections into a structured multi-section CSV."""
    buf = io.StringIO()
    writer = csv.writer(buf)

    writer.writerow(["STELLARIS OBSERVATION REPORT"])
    writer.writerow(["Title", report["title"]])
    writer.writerow(["Location", report["location"]])
    writer.writerow(["Coordinates", f"{report['coordinates']['latitude']}, {report['coordinates']['longitude']}"])
    writer.writerow(["Generated At (UTC)", report["generated_at"]])
    writer.writerow(["Range (UTC)", report["date_range"]["start"], report["date_range"]["end"]])
    writer.writerow([])

    if report["included"]["sensor_readings"]:
        writer.writerow(["--- AMBIENT LIGHT SENSOR READINGS (TSL2591 / LUX) ---"])
        writer.writerow(["ID", "Device ID", "Illuminance (lux)", "Status", "Recorded At (UTC)"])
        if report["sensor_readings"]:
            for r in report["sensor_readings"]:
                writer.writerow([r["id"], r["device_id"], r["lux"], r["sensor_status"], r["recorded_at"]])
        else:
            writer.writerow(["No real sensor readings stored in selected range"])
        writer.writerow([])

    if report["included"]["air_quality_records"]:
        writer.writerow(["--- AIR QUALITY RECORDS ---"])
        writer.writerow(["ID", "Location", "Station", "AQI", "Category", "PM2.5 (ug/m3)", "PM10 (ug/m3)", "Source", "Mode", "Recorded At (UTC)"])
        if report["air_quality_records"]:
            for r in report["air_quality_records"]:
                writer.writerow([
                    r["id"], r["location"], r["station_name"], r["aqi"], r["aqi_category"],
                    r["pm25"], r["pm10"], r["source_name"], r["data_mode"], r["recorded_at"],
                ])
        else:
            writer.writerow(["No air-quality records stored in selected range"])
        writer.writerow([])

    if report["included"]["sky_analyses"]:
        writer.writerow(["--- SKY IMAGE ANALYSES (OPENCV) ---"])
        writer.writerow(["ID", "Filename", "Brightness (%)", "RMS Contrast", "Unverified bright mask (%)", "Bright Point Candidates", "Analyzed At (UTC)"])
        if report["sky_analyses"]:
            for r in report["sky_analyses"]:
                writer.writerow([
                    r["id"], r["filename"], r["brightness_pct"], r["rms_contrast"],
                    r["estimated_cloud_cover_pct"], r["bright_point_candidates"], r["analyzed_at"],
                ])
        else:
            writer.writerow(["No sky image analyses stored in selected range"])
        writer.writerow([])

    if report.get("astronomy"):
        astro = report["astronomy"]
        writer.writerow(["--- ASTRONOMICAL CONDITIONS (SKYFIELD DE421) ---"])
        writer.writerow(["Calculated for", astro["observation_time_local"]])
        writer.writerow(["Moon Phase", astro["moon_phase_name"], "Illumination (%)", astro["moon_illumination_pct"]])
        writer.writerow(["Sunrise", astro["sunrise"] or "N/A", "Sunset", astro["sunset"] or "N/A"])
        writer.writerow(["Astro Twilight End", astro["astronomical_twilight_end"] or "N/A", "Astro Twilight Start", astro["astronomical_twilight_start"] or "N/A"])
        writer.writerow(["Body", "Altitude (deg)", "Azimuth (deg)", "Compass", "Distance (AU)"])
        for obj in astro["all_objects"]:
            writer.writerow([obj["name"], obj["altitude_deg"], obj["azimuth_deg"], obj["compass_dir"], obj["distance_au"]])

    return buf.getvalue()


def render_report_pdf(report: Dict[str, Any]) -> bytes:
    """Render a clean scientific PDF report using ReportLab."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=36, rightMargin=36, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("StellarisTitle", parent=styles["Heading1"], fontSize=16, textColor=colors.HexColor("#0f172a"))
    h2_style = ParagraphStyle("StellarisH2", parent=styles["Heading2"], fontSize=12, textColor=colors.HexColor("#1e3a8a"), spaceBefore=10)
    body_style = ParagraphStyle("StellarisBody", parent=styles["Normal"], fontSize=9, leading=13)

    story: List[Any] = [
        Paragraph(escape(report["title"]), title_style),
        Spacer(1, 6),
        Paragraph(
            f"<b>Location:</b> {escape(report['location'])} "
            f"({report['coordinates']['latitude']:.4f}, {report['coordinates']['longitude']:.4f}, {report['coordinates']['elevation_m']} m)<br/>"
            f"<b>Timezone:</b> {report['timezone']} | <b>Generated (UTC):</b> {report['generated_at']}<br/>"
            f"<b>Range:</b> {report['date_range']['start']} to {report['date_range']['end']}",
            body_style,
        ),
        Spacer(1, 10),
        Paragraph(
            "<i>Scientific Note: TSL2591 readings represent local ambient illuminance (lux), not calibrated astronomical "
            "sky brightness. AQI/PM2.5 are environmental particulate indicators, and OpenCV masks show bright image regions, not measured cloud cover.</i>",
            body_style,
        ),
        Spacer(1, 10),
    ]

    if report["included"]["sensor_readings"]:
        # Sensor table
        story.append(Paragraph(f"Ambient Light Sensor Readings ({len(report['sensor_readings'])} records)", h2_style))
        if report["sensor_readings"]:
            s_data = [["Device ID", "Lux", "Status", "Timestamp (UTC)"]] + [
                [r["device_id"], f"{r['lux']:.3f}", r["sensor_status"], r["recorded_at"][:19]]
                for r in report["sensor_readings"]
            ]
            t = Table(s_data, repeatRows=1, colWidths=[110, 80, 80, 210])
            t.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
            ]))
            story.append(t)
        else:
            story.append(Paragraph("No real ESP32 sensor readings available in this range.", body_style))

    if report["included"]["air_quality_records"]:
        # Air quality table
        story.append(Paragraph(f"Air Quality Records ({len(report['air_quality_records'])} records)", h2_style))
        if report["air_quality_records"]:
            a_data = [["Location", "AQI", "Category", "PM2.5", "Source / Mode", "Timestamp"]] + [
                [
                    r["location"][:22],
                    str(r["aqi"]) if r["aqi"] is not None else "N/A",
                    r["aqi_category"],
                    f"{r['pm25']:.1f}" if r["pm25"] is not None else "N/A",
                    f"{r['source_name'][:20]} ({r['data_mode']})",
                    r["recorded_at"][:19],
                ]
                for r in report["air_quality_records"]
            ]
            t = Table(a_data, repeatRows=1, colWidths=[90, 45, 70, 50, 125, 100])
            t.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
            ]))
            story.append(t)
        else:
            story.append(Paragraph("No air quality records stored in this range.", body_style))

    if report["included"]["sky_analyses"]:
        # Sky analysis table
        story.append(Paragraph(f"Sky Image Analyses ({len(report['sky_analyses'])} records)", h2_style))
        if report["sky_analyses"]:
            k_data = [["Filename", "Brightness", "Contrast", "Mask %", "Candidates", "Analyzed At"]] + [
                [
                    r["filename"][:22],
                    f"{r['brightness_pct']:.1f}%",
                    f"{r['rms_contrast']:.1f}",
                    f"{r['estimated_cloud_cover_pct']:.1f}%" if r["estimated_cloud_cover_pct"] is not None else "N/A",
                    str(r["bright_point_candidates"]),
                    r["analyzed_at"][:19],
                ]
                for r in report["sky_analyses"]
            ]
            t = Table(k_data, repeatRows=1, colWidths=[110, 65, 65, 75, 65, 100])
            t.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
            ]))
            story.append(t)
        else:
            story.append(Paragraph("No sky image analyses stored in this range.", body_style))

    # Astronomy snapshot
    if report.get("astronomy"):
        astro = report["astronomy"]
        story.append(Paragraph("Astronomical Ephemeris Snapshot (Skyfield DE421)", h2_style))
        story.append(
            Paragraph(
                f"Moon: {astro['moon_phase_name']} ({astro['moon_illumination_pct']}% illuminated, alt {astro['moon_altitude_deg']}°) | "
                f"Sunrise: {astro['sunrise'] or 'N/A'} | Sunset: {astro['sunset'] or 'N/A'}",
                body_style,
            )
        )
        story.append(Paragraph("Calculated for " + astro["observation_time_local"], body_style))
        p_data = [["Object", "Altitude", "Azimuth", "Compass", "Distance (AU)"]] + [
            [o["name"], f"{o['altitude_deg']:.2f}°", f"{o['azimuth_deg']:.2f}°", o["compass_dir"], str(o["distance_au"])]
            for o in astro["all_objects"]
        ]
        t = Table(p_data, colWidths=[90, 90, 90, 80, 130])
        t.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
        ]))
        story.append(t)

    doc.build(story)
    return buf.getvalue()
