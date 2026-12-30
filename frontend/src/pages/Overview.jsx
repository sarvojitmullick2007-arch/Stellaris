import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Camera,
  CloudSun,
  Compass,
  Cpu,
  Info,
  Moon,
  RefreshCw,
  Sparkles,
  Sun,
  Wind,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import StatCard from '../components/StatCard';
import WeatherQuality from '../components/WeatherQuality';
import EmptyState from '../components/EmptyState';
import { InteractiveLineChart } from '../components/Charts';
import RingedPlanet from '../components/RingedPlanet';

export default function Overview() {
  const { settings, setActivePage, formatTimestamp, lastSensorEvent, notify } = useApp();
  const [data, setData] = useState(null);
  const [target, setTarget] = useState('Jupiter');
  const [loading, setLoading] = useState(true);

  const loadOverview = useCallback(async (selectedTarget = target) => {
    try {
      const res = await api.getOverview(selectedTarget);
      setData(res);
    } catch (err) {
      notify(err.message || 'Failed to load overview', 'error');
    } finally {
      setLoading(false);
    }
  }, [target, notify]);

  useEffect(() => {
    loadOverview(target);
  }, [loadOverview, target, settings]);

  useEffect(() => {
    if (lastSensorEvent && !lastSensorEvent.is_simulated) {
      loadOverview(target);
    }
  }, [lastSensorEvent, loadOverview, target]);

  const sensor = data?.ambient_light;
  const sensorReading = sensor?.reading;
  const validLux = sensorReading && !['error', 'saturated'].includes(sensorReading.sensor_status);
  const aqi = data?.air_quality;
  const skyLatest = data?.sky_analysis?.latest;
  const astro = data?.astronomy;
  const devices = data?.devices;

  const aqiTone = (cat) => {
    if (!cat || cat === 'Unavailable') return 'muted';
    if (cat === 'Good' || cat === 'Satisfactory') return 'success';
    if (cat === 'Moderate') return 'warning';
    return 'error';
  };

  const sensorTone = (st) => {
    if (st === 'connected') return 'success';
    if (st === 'disconnected') return 'warning';
    if (st === 'error') return 'error';
    return 'muted';
  };

  const fmtTimeOnly = (iso) => {
    if (!iso) return 'N/A';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString([], { timeZone: astro?.timezone || settings?.timezone, hour12: settings?.time_format === '12h', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Astronomical Observatory Hero Composition */}
      <section className="hero-panel">
        <div className="hero-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="hero-identity"><Sparkles size={14} /> STELLARIS</div>
            <div>
              <h1
                className="font-display"
                style={{ fontSize: 'clamp(26px, 2.4vw, 32px)', lineHeight: 1.16 }}
              >
                Explore the night. <span>Understand the sky.</span>
              </h1>
            </div>

            <p style={{ color: 'var(--text-secondary)', fontSize: 14, maxWidth: 590 }}>
              Your intelligent platform for understanding astronomical observing conditions through environmental
              sensing, particulate air-quality tracking, smartphone sky analysis, and JPL DE421 celestial ephemeris.
            </p>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
              <button className="btn btn-primary btn-glow" onClick={() => setActivePage('planner')}>
                <Compass size={16} /> Explore Observation Conditions <ArrowRight size={15} />
              </button>
              <button className="btn" onClick={() => setActivePage('astronomy')}>
                <Sparkles size={15} color="#7dd3fc" /> Astronomy Explorer
              </button>
              <button className="btn" onClick={() => loadOverview(target)} disabled={loading}>
                <RefreshCw size={15} className={loading ? 'spin' : ''} /> Sync
              </button>
            </div>
          </div>

          <RingedPlanet />
        </div>
      </section>

      {settings && <WeatherQuality latitude={settings.latitude} longitude={settings.longitude}
        location={settings.location_name} />}

      {/* Scientific Integrity Disclaimer */}
      <div className="notice-banner">
        <Info size={16} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Scientific Telemetry Standard:</strong> TSL2591 values measure local ambient illuminance in{' '}
          <span className="mono">lux</span> (not calibrated astronomical limiting magnitude). AQI and PM2.5 act as
          environmental aerosol indicators, and OpenCV masks show bright pixels, not measured clouds.
        </div>
      </div>

      {/* 6 Distinct Observatory Telemetry Cards */}
      {loading && !data ? (
        <div className="grid-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="card" style={{ height: 156 }}>
              <div className="skeleton" style={{ width: '55%', marginBottom: 14 }} />
              <div className="skeleton" style={{ width: '40%', height: 30, marginBottom: 12 }} />
              <div className="skeleton" style={{ width: '80%' }} />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid-6">
          <StatCard
            title="Ambient Light Intensity"
            accent="cyan"
            icon={Sun}
            value={validLux ? sensorReading.lux.toFixed(3) : 'No data'}
            unit={validLux ? 'lux' : ''}
            badge={
              sensor?.connection_status === 'connected'
                ? 'Live'
                : sensor?.connection_status === 'disconnected'
                  ? 'Offline'
                  : sensor?.connection_status === 'error' ? 'Sensor error' : 'Awaiting Data'
            }
            badgeTone={sensorTone(sensor?.connection_status)}
            subtitle={
              sensor?.available
                ? `Node ${sensorReading.device_id} · Relative ambient lux`
                : 'Awaiting ESP32 + TSL2591 telemetry'
            }
            footer={
              sensor?.available
                ? `Last packet: ${formatTimestamp(sensorReading.recorded_at)}`
                : 'Connect ESP32 to POST /api/sensors/readings'
            }
            onClick={() => setActivePage('live')}
          />

          <StatCard
            title="Air Quality Index"
            accent="violet"
            icon={Wind}
            value={aqi?.available ? Math.round(aqi.aqi) : 'Unavailable'}
            unit={aqi?.available ? 'NAQI' : ''}
            badge={aqi?.available ? `${aqi.aqi_category} (${aqi.data_mode})` : 'Unavailable'}
            badgeTone={aqiTone(aqi?.aqi_category)}
            subtitle={aqi?.available ? aqi.source_name : 'No CPCB/public AQI record stored'}
            footer={
              aqi?.recorded_at
                ? `Updated: ${formatTimestamp(aqi.recorded_at)}`
                : 'Open Air Quality to fetch or log CPCB data'
            }
            onClick={() => setActivePage('aqi')}
          />

          <StatCard
            title="PM2.5 Concentration"
            accent="blue"
            icon={Activity}
            value={aqi?.pm25 !== null && aqi?.pm25 !== undefined ? aqi.pm25.toFixed(1) : 'No data'}
            unit={aqi?.pm25 !== null && aqi?.pm25 !== undefined ? 'µg/m³' : ''}
            badge={aqi?.pm10 !== null && aqi?.pm10 !== undefined ? `PM10 ${aqi.pm10.toFixed(1)}` : 'Particulate'}
            badgeTone={aqi?.pm25 !== null && aqi?.pm25 !== undefined ? 'info' : 'muted'}
            subtitle={
              aqi?.station_name ? `Station: ${aqi.station_name}` : 'Fine particulate indicator'
            }
            footer="Environmental aerosol indicator (not cloud cover)"
            onClick={() => setActivePage('aqi')}
          />

          <StatCard
            title="Sky Image Analysis"
            accent="emerald"
            icon={Camera}
            value={
              skyLatest
                ? skyLatest.estimated_cloud_cover_pct !== null
                  ? `${skyLatest.estimated_cloud_cover_pct.toFixed(1)}%`
                  : 'Analyzed'
                : 'No image'
            }
            unit={skyLatest?.estimated_cloud_cover_pct !== null && skyLatest ? 'bright mask' : ''}
            badge={skyLatest ? skyLatest.analysis_status : 'Empty'}
            badgeTone={skyLatest ? 'violet' : 'muted'}
            subtitle={
              skyLatest
                ? `${skyLatest.filename} · ${skyLatest.bright_point_candidates} bright pts`
                : 'Upload a smartphone night-sky photo'
            }
            footer={
              skyLatest
                ? `Analyzed: ${formatTimestamp(skyLatest.analyzed_at)}`
                : 'OpenCV luminance & cloud-mask pipeline'
            }
            onClick={() => setActivePage('sky')}
          />

          <StatCard
            title="Astronomical Conditions"
            accent="amber"
            icon={Moon}
            value={astro ? `${astro.moon_illumination_pct.toFixed(0)}%` : '—'}
            unit={astro ? astro.moon_phase_name : ''}
            badge={astro?.is_astronomical_night ? 'Astro Night' : 'Twilight / Day'}
            badgeTone={astro?.is_astronomical_night ? 'info' : 'warning'}
            subtitle={
              astro
                ? `Moon ${astro.moon_altitude_deg.toFixed(1)}° · ${astro.selected_object.name} ${astro.selected_object.altitude_deg.toFixed(1)}°`
                : ''
            }
            footer={
              astro
                ? `Sunset ${fmtTimeOnly(astro.sunset)} · Sunrise ${fmtTimeOnly(astro.sunrise)}`
                : 'Powered by Skyfield DE421'
            }
            onClick={() => setActivePage('astronomy')}
          />

          <StatCard
            title="Device Connectivity"
            accent="slate"
            icon={Cpu}
            value={devices ? `${devices.connected}/${devices.total}` : '0/0'}
            unit="online"
            badge={devices?.connected > 0 ? 'Telemetry Active' : 'Awaiting Connection'}
            badgeTone={devices?.connected > 0 ? 'success' : 'muted'}
            subtitle={
              devices?.total > 0
                ? `${devices.total} registered ESP32 node(s)`
                : 'No ESP32 nodes registered yet'
            }
            footer={
              sensorReading
                ? `Last packet: ${formatTimestamp(sensorReading.recorded_at)}`
                : 'Configure firmware in Device Management'
            }
            onClick={() => setActivePage('devices')}
          />
        </div>
      )}

      <hr className="luminous-divider" />

      {/* Charts Row */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">
                <Sun size={16} color="#38bdf8" /> Ambient Light Telemetry (lux)
              </div>
              <div className="card-subtitle">Real ESP32 + TSL2591 readings (last 24h)</div>
            </div>
            <button className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setActivePage('live')}>
              Open Console
            </button>
          </div>
          <InteractiveLineChart
            data={(data?.charts?.lux_history || []).map((r) => ({
              label: new Date(r.recorded_at).toLocaleTimeString([], { timeZone: astro?.timezone || settings?.timezone, hour12: settings?.time_format === '12h', hour: '2-digit', minute: '2-digit' }),
              lux: r.lux,
            }))}
            xKey="label"
            series={[{ key: 'lux', label: 'Ambient Lux', color: '#38bdf8' }]}
            unit=" lux"
            height={215}
          />
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">
                <Wind size={16} color="#a78bfa" /> Air Quality & PM2.5 Trend
              </div>
              <div className="card-subtitle">Stored CPCB / provider environmental history</div>
            </div>
            <button className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setActivePage('aqi')}>
              Inspect AQI
            </button>
          </div>
          <InteractiveLineChart
            data={(data?.charts?.aqi_history || []).map((r) => ({
              label: new Date(r.recorded_at).toLocaleDateString([], { month: 'short', day: 'numeric' }),
              aqi: r.aqi,
              pm25: r.pm25,
            }))}
            xKey="label"
            series={[
              { key: 'aqi', label: 'AQI', color: '#a78bfa' },
              { key: 'pm25', label: 'PM2.5 (µg/m³)', color: '#38bdf8' },
            ]}
            height={215}
          />
        </div>
      </div>

      {/* Ephemeris Snapshot & Recent Sky Gallery */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">
                <CloudSun size={16} color="#60a5fa" /> Celestial Ephemeris & Twilight
              </div>
              <div className="card-subtitle">Skyfield DE421 coordinates for {data?.location}</div>
            </div>
            <select
              className="select"
              style={{ width: 135 }}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              aria-label="Select celestial target"
            >
              {['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Sun'].map((obj) => (
                <option key={obj} value={obj}>{obj}</option>
              ))}
            </select>
          </div>

          {astro ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="grid-2" style={{ gap: 10 }}>
                <div style={{ padding: 11, borderRadius: 8, background: 'rgba(56, 189, 248, 0.05)', border: '1px solid rgba(56, 189, 248, 0.2)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Target ({astro.selected_object.name})</div>
                  <div className="font-display" style={{ fontSize: 16, fontWeight: 600, marginTop: 2 }}>
                    Alt {astro.selected_object.altitude_deg.toFixed(1)}° · Az {astro.selected_object.azimuth_deg.toFixed(1)}° ({astro.selected_object.compass_dir})
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {astro.selected_object.visibility_note}
                  </div>
                </div>

                <div style={{ padding: 11, borderRadius: 8, background: 'rgba(139, 92, 246, 0.05)', border: '1px solid rgba(139, 92, 246, 0.2)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Astronomical Darkness</div>
                  <div className="mono" style={{ fontSize: 14, fontWeight: 600, marginTop: 2 }}>
                    {fmtTimeOnly(astro.astronomical_twilight_end)} → {fmtTimeOnly(astro.astronomical_twilight_start)}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {astro.is_astronomical_night ? 'Deep astronomical darkness active' : 'Outside full astronomical night'}
                  </div>
                </div>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Body</th>
                      <th>Alt</th>
                      <th>Az</th>
                      <th>Rise / Set</th>
                    </tr>
                  </thead>
                  <tbody>
                    {astro.all_objects.slice(0, 5).map((o) => (
                      <tr key={o.name}>
                        <td><strong>{o.name}</strong></td>
                        <td className="mono">{o.altitude_deg.toFixed(1)}°</td>
                        <td className="mono">{o.azimuth_deg.toFixed(0)}° {o.compass_dir}</td>
                        <td className="mono">{fmtTimeOnly(o.rise_time)} / {fmtTimeOnly(o.set_time)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <EmptyState title="Loading astronomy snapshot" description="Calculating ephemeris data..." />
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">
                <Camera size={16} color="#38bdf8" /> Recent Sky Image Diagnostics
              </div>
              <div className="card-subtitle">Smartphone astrophotography & cloud-mask pipeline</div>
            </div>
            <button className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setActivePage('sky')}>
              Open Studio
            </button>
          </div>

          {data?.sky_analysis?.recent?.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {data.sky_analysis.recent.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 9,
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(8, 14, 32, 0.65)',
                  }}
                >
                  <img
                    src={item.processed_url}
                    alt={item.filename}
                    style={{ width: 68, height: 50, objectFit: 'cover', borderRadius: 6, flexShrink: 0, border: '1px solid rgba(56,189,248,0.22)' }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 500, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.filename}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      Bright mask: {item.estimated_cloud_cover_pct?.toFixed(1) ?? 'N/A'}% · Bright pts: {item.bright_point_candidates}
                    </div>
                  </div>
                  <span className="badge badge-violet">{item.brightness_pct.toFixed(1)}% lum</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Camera}
              title="No sky photographs analyzed yet"
              description="Upload a smartphone night-sky photo in Sky Analysis to inspect brightness, contrast, and cloud-like regions."
              action={
                <button className="btn btn-primary" onClick={() => setActivePage('sky')}>
                  Analyze Sky Photo
                </button>
              }
            />
          )}
        </div>
      </div>

      {/* Quick Observatory Navigation */}
      <div className="card">
        <div className="font-display" style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>
          Observatory Subsystems
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {[
            ['live', 'Live Sensor Console'],
            ['sky', 'Astrophotography Studio'],
            ['aqi', 'CPCB Air Quality'],
            ['astronomy', 'Astronomy Explorer'],
            ['planner', 'Observation Planner'],
            ['history', 'Historical Analytics'],
            ['reports', 'Export CSV / PDF Reports'],
            ['devices', 'ESP32 Device Setup'],
          ].map(([id, label]) => (
            <button key={id} className="btn" onClick={() => setActivePage(id)}>
              {label} <ArrowRight size={13} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
