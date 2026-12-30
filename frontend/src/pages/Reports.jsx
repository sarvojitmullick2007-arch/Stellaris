import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileBarChart, FileText, RefreshCw } from 'lucide-react';
import { api, downloadFile } from '../api/client';
import { useApp } from '../context/AppContext';

export default function Reports() {
  const { settings, formatTimestamp, notify } = useApp();
  const [location, setLocation] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [includeSensors, setIncludeSensors] = useState(true);
  const [includeAqi, setIncludeAqi] = useState(true);
  const [includeSky, setIncludeSky] = useState(true);
  const [includeAstro, setIncludeAstro] = useState(true);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (settings?.location_name && !location) {
      setLocation(settings.location_name);
    }
  }, [settings, location]);

  const buildParams = useCallback(() => {
    const p = {
      include_sensors: includeSensors,
      include_air_quality: includeAqi,
      include_sky_images: includeSky,
      include_astronomy: includeAstro,
    };
    if (location.trim()) p.location = location.trim();
    if (startTime) p.start_time = startTime;
    if (endTime) p.end_time = endTime;
    return p;
  }, [location, startTime, endTime, includeSensors, includeAqi, includeSky, includeAstro]);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getReportPreview(buildParams());
      setReport(res);
    } catch (err) {
      setReport(null);
      notify(err.message || 'Failed to build report preview', 'error');
    } finally {
      setLoading(false);
    }
  }, [buildParams, notify]);

  useEffect(() => {
    loadPreview();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const exportUrl = (fmt) => {
    const qs = new URLSearchParams();
    Object.entries(buildParams()).forEach(([k, v]) => qs.set(k, String(v)));
    return `/api/reports/export/${fmt}?${qs.toString()}`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div>
            <div className="card-title"><FileBarChart size={17} color="#38bdf8" /> Structured Report Builder</div>
            <div className="card-subtitle">Stored records in the selected range · Times in {settings?.timezone} · Skyfield snapshot at end, start or now</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={loadPreview} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'spin' : ''} /> Generate Preview
            </button>
            <button className="btn" onClick={() => downloadFile(exportUrl('csv'), 'stellaris_reports.csv').catch(err => notify(err.message, 'error'))}>
              <Download size={14} /> Download CSV
            </button>
            <button className="btn" onClick={() => downloadFile(exportUrl('pdf'), 'stellaris_reports.pdf').catch(err => notify(err.message, 'error'))}>
              <FileText size={14} /> Download PDF
            </button>
          </div>
        </div>

        <div className="grid-3">
          <div className="field">
            <label htmlFor="rep-loc">Location Header</label>
            <input id="rep-loc" className="input" value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="rep-start">Start Date/Time (optional)</label>
            <input id="rep-start" className="input" type="datetime-local" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="rep-end">End Date/Time (optional)</label>
            <input id="rep-end" className="input" type="datetime-local" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 13 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={includeSensors} onChange={(e) => setIncludeSensors(e.target.checked)} />
            Ambient Light Readings
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={includeAqi} onChange={(e) => setIncludeAqi(e.target.checked)} />
            AQI & PM2.5 Records
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={includeSky} onChange={(e) => setIncludeSky(e.target.checked)} />
            Sky Image Analyses
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={includeAstro} onChange={(e) => setIncludeAstro(e.target.checked)} />
            Skyfield Astronomical Snapshot
          </label>
        </div>
      </div>

      {report && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: 12 }}>
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>{report.title}</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
              Coordinates: {report.coordinates.latitude.toFixed(4)}°, {report.coordinates.longitude.toFixed(4)}° ·
              Timezone: {report.timezone} · Generated: {formatTimestamp(report.generated_at)}
            </div>
          </div>

          <div className="grid-4">
            {report.included?.sensor_readings && (<div style={{ padding: 10, borderRadius: 8, background: 'rgba(255,255,255,0.025)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Sensor Readings</div>
              <div className="mono" style={{ fontSize: 20, fontWeight: 700 }}>{report.summary_counts.sensor_readings}</div>
            </div>)}
            {report.included?.air_quality_records && (<div style={{ padding: 10, borderRadius: 8, background: 'rgba(255,255,255,0.025)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Air Quality Records</div>
              <div className="mono" style={{ fontSize: 20, fontWeight: 700 }}>{report.summary_counts.air_quality_records}</div>
            </div>)}
            {report.included?.sky_analyses && (<div style={{ padding: 10, borderRadius: 8, background: 'rgba(255,255,255,0.025)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Sky Image Analyses</div>
              <div className="mono" style={{ fontSize: 20, fontWeight: 700 }}>{report.summary_counts.sky_analyses}</div>
            </div>)}
            <div style={{ padding: 10, borderRadius: 8, background: 'rgba(255,255,255,0.025)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Saved Plans</div>
              <div className="mono" style={{ fontSize: 20, fontWeight: 700 }}>{report.summary_counts.observation_summaries}</div>
            </div>
          </div>

          {report.included?.air_quality_records && report.air_quality_records.length > 0 && (
            <div>
              <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Included Air Quality Records</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Location</th>
                      <th>AQI</th>
                      <th>Category</th>
                      <th>PM2.5</th>
                      <th>Source / Mode</th>
                      <th>Recorded At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.air_quality_records.slice(0, 10).map((r) => (
                      <tr key={r.id}>
                        <td>{r.location}</td>
                        <td className="mono">{r.aqi ?? '—'}</td>
                        <td>{r.aqi_category}</td>
                        <td className="mono">{r.pm25 ?? '—'}</td>
                        <td>{r.source_name} ({r.data_mode})</td>
                        <td className="mono">{formatTimestamp(r.recorded_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {report.astronomy && (
            <div>
              <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Astronomical Ephemeris Snapshot</h3>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 8 }}>
                Moon: {report.astronomy.moon_phase_name} ({report.astronomy.moon_illumination_pct}% illuminated) ·
                Ephemeris: {report.astronomy.ephemeris_source} · Calculated for {formatTimestamp(report.astronomy.observation_time_utc)}
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Object</th>
                      <th>Altitude</th>
                      <th>Azimuth</th>
                      <th>Compass</th>
                      <th>Distance (AU)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.astronomy.all_objects.map((o) => (
                      <tr key={o.name}>
                        <td><strong>{o.name}</strong></td>
                        <td className="mono">{o.altitude_deg.toFixed(2)}°</td>
                        <td className="mono">{o.azimuth_deg.toFixed(1)}°</td>
                        <td>{o.compass_dir}</td>
                        <td className="mono">{o.distance_au}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
