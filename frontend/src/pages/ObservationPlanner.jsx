import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  FolderOpen,
  HelpCircle,
  Info,
  Moon,
  Save,
  Sparkles,
  Sun,
  Wind,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import WeatherQuality from '../components/WeatherQuality';
import EmptyState from '../components/EmptyState';

const OBJECTS = ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Sun'];

function PlannerHeroIllustration() {
  return (
    <svg viewBox="0 0 340 200" style={{ width: '100%', maxWidth: 310, display: 'block', margin: '0 auto' }} aria-hidden="true">
      <defs>
        <linearGradient id="plannerArc" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.15" />
          <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.25" />
        </linearGradient>
      </defs>
      <line x1="20" y1="165" x2="320" y2="165" stroke="rgba(148, 163, 184, 0.28)" strokeWidth="1.2" strokeDasharray="4 4" />
      <path d="M 42 165 A 128 120 0 0 1 298 165" fill="none" stroke="url(#plannerArc)" strokeWidth="2.5" />
      <path d="M 74 165 A 96 86 0 0 1 266 165" fill="none" stroke="rgba(167, 139, 250, 0.32)" strokeWidth="1.2" strokeDasharray="3 4" />
      <circle cx="170" cy="45" r="7" fill="#38bdf8" />
      <circle cx="170" cy="45" r="15" fill="#38bdf8" fillOpacity="0.18" />
      <circle cx="244" cy="96" r="11" fill="#1e293b" stroke="#a78bfa" strokeWidth="1.5" />
      <circle cx="96" cy="108" r="3" fill="#38bdf8" />
      <circle cx="282" cy="54" r="2" fill="#e0f2fe" fillOpacity="0.65" />
      <circle cx="62" cy="60" r="2" fill="#93c5fd" fillOpacity="0.55" />
    </svg>
  );
}

export default function ObservationPlanner() {
  const { settings, formatTimestamp, notify } = useApp();
  const [target, setTarget] = useState('Jupiter');
  const [location, setLocation] = useState(settings?.location_name || '');
  const [lat, setLat] = useState(String(settings?.latitude ?? ''));
  const [lon, setLon] = useState(String(settings?.longitude ?? ''));
  const [obsTime, setObsTime] = useState('');
  const [plan, setPlan] = useState(null);
  const [sensorLatest, setSensorLatest] = useState(null);
  const [aqiLatest, setAqiLatest] = useState(null);
  const [skyLatest, setSkyLatest] = useState(null);
  const [savedPlans, setSavedPlans] = useState([]);
  const [reviewedSaved, setReviewedSaved] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (settings) {
      setLocation(settings.location_name);
      setLat(String(settings.latitude));
      setLon(String(settings.longitude));
    }
  }, [settings]);

  const loadSavedPlans = useCallback(async () => {
    try {
      const res = await api.getObservationHistory(12);
      setSavedPlans(res.summaries || []);
    } catch (err) {
      notify(err.message || 'Unable to load saved plans.', 'error');
    }
  }, [notify]);

  const runPlanner = useCallback(
    async (saveSummary = false) => {
      setLoading(true);
      try {
        if (settings && (!location.trim() || lat === '' || lon === '')) {
          throw new Error('Enter the site name, latitude and longitude.');
        }
        const payload = { target_object: target, save_summary: saveSummary };
        if (location.trim()) payload.location = location.trim();
        if (lat !== '' && lon !== '') {
          payload.latitude = Number(lat);
          payload.longitude = Number(lon);
        }
        if (settings?.timezone) payload.timezone = settings.timezone;
        if (obsTime) payload.observation_time = obsTime;

        const res = await api.planObservation(payload);
        setPlan(res);
        setSensorLatest(res.source_details.sensor);
        setAqiLatest(res.source_details.air_quality);
        setSkyLatest(res.source_details.sky);
        setReviewedSaved(null);
        if (saveSummary) {
          await loadSavedPlans();
          notify('Observation plan saved to SQLite history.', 'success');
        }
      } catch (err) {
        setPlan(null);
        notify(err.message || 'Observation planning failed', 'error');
      } finally {
        setLoading(false);
      }
    },
    [target, location, lat, lon, obsTime, settings, notify, loadSavedPlans]
  );

  useEffect(() => {
    loadSavedPlans();
    runPlanner(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const fmtTime = (iso) => {
    if (!iso) return 'Does not occur';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString([], { timeZone: astro?.timezone || settings?.timezone, hour12: settings?.time_format === '12h', hour: '2-digit', minute: '2-digit' });
  };

  const factorIcon = (st) => {
    if (st === 'good') return <CheckCircle2 size={17} color="#4ade80" style={{ flexShrink: 0, marginTop: 1 }} />;
    if (st === 'warning') return <AlertTriangle size={17} color="#f87171" style={{ flexShrink: 0, marginTop: 1 }} />;
    if (st === 'caution') return <AlertTriangle size={17} color="#fbbf24" style={{ flexShrink: 0, marginTop: 1 }} />;
    if (st === 'unavailable') return <HelpCircle size={17} color="#7c90b2" style={{ flexShrink: 0, marginTop: 1 }} />;
    return <Info size={17} color="#38bdf8" style={{ flexShrink: 0, marginTop: 1 }} />;
  };

  const astro = plan?.astronomy;
  const targetObj = astro?.selected_object;
  const moonObj = astro?.all_objects?.find((o) => o.name === 'Moon');

  const availableFactors = plan?.factors?.filter((f) => f.status !== 'unavailable') || [];
  const missingFactors = plan?.factors?.filter((f) => f.status === 'unavailable') || [];
  const limitationFactors = plan?.factors?.filter((f) => f.status === 'warning' || f.status === 'caution') || [];

  const timelineEvents = astro
    ? [
        { label: 'Sunset', time: astro.sunset, kind: 'Solar' },
        { label: 'Civil Twilight Ends', time: astro.civil_twilight_end, kind: 'Twilight' },
        { label: 'Nautical Twilight Ends', time: astro.nautical_twilight_end, kind: 'Twilight' },
        { label: 'Astronomical Darkness Begins', time: astro.astronomical_twilight_end, kind: 'Dark Sky' },
        { label: `${targetObj?.name} Rise`, time: targetObj?.rise_time, kind: 'Target' },
        { label: `${targetObj?.name} Transit`, time: targetObj?.transit_time, kind: 'Target' },
        { label: `${targetObj?.name} Set`, time: targetObj?.set_time, kind: 'Target' },
        { label: 'Moonrise / Moonset', time: moonObj?.rise_time || moonObj?.set_time, kind: 'Lunar' },
        { label: 'Astronomical Dawn', time: astro.astronomical_twilight_start, kind: 'Twilight' },
        { label: 'Sunrise', time: astro.sunrise, kind: 'Solar' },
      ]
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* 1. Hero Section */}
      <section className="hero-panel">
        <div className="hero-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="eyebrow">Multi-Source Intelligence</span>
            <h1 className="font-display" style={{ fontSize: 'clamp(26px, 3vw, 34px)', fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.15 }}>
              OBSERVATION PLANNER
            </h1>
            <p style={{ fontSize: 16, fontWeight: 500, color: '#93c5fd' }}>
              Plan your next observation with environmental and celestial intelligence.
            </p>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', maxWidth: 580 }}>
              Synthesizes live TSL2591 ambient light readings, CPCB particulate air quality, OpenCV sky image
              cloud-cover estimates, and Skyfield DE421 celestial coordinates into one transparent session brief.
            </p>
          </div>
          <PlannerHeroIllustration />
        </div>
      </section>

      {/* 2. Balanced Observation Configuration Panel */}
      <section className="card card-accent-blue">
        <div className="card-header" style={{ marginBottom: 14 }}>
          <div>
            <div className="card-title"><Compass size={17} color="#38bdf8" /> Session Configuration</div>
            <div className="card-subtitle">Sky positions use the planned time. Environmental readings are the latest available, not forecasts.</div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="grid-3">
            <div className="field">
              <label htmlFor="plan-target">Target Celestial Object</label>
              <select id="plan-target" className="select" value={target} onChange={(e) => setTarget(e.target.value)}>
                {OBJECTS.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="plan-loc">Observation Location</label>
              <input id="plan-loc" className="input" value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="plan-time">Planned time ({settings?.timezone}, blank = now)</label>
              <input id="plan-time" className="input" type="datetime-local" value={obsTime} onChange={(e) => setObsTime(e.target.value)} />
            </div>
          </div>

          <div className="grid-3" style={{ alignItems: 'end' }}>
            <div className="field">
              <label htmlFor="plan-lat">Latitude (°)</label>
              <input id="plan-lat" className="input mono" type="number" step="0.0001" min="-90" max="90" value={lat} onChange={(e) => setLat(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="plan-lon">Longitude (°)</label>
              <input id="plan-lon" className="input mono" type="number" step="0.0001" min="-180" max="180" value={lon} onChange={(e) => setLon(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" onClick={() => runPlanner(false)} disabled={loading}>
                <Compass size={15} /> {loading ? 'Evaluating...' : 'Evaluate Conditions'}
              </button>
              <button className="btn" onClick={() => runPlanner(true)} disabled={loading}>
                <Save size={15} /> Save Plan
              </button>
            </div>
          </div>
        </div>
      </section>

      <WeatherQuality latitude={lat} longitude={lon} location={location} day={obsTime.slice(0, 10)} />

      {plan && (
        <>
          {/* 3. Five Observation Result Cards */}
          <section>
            <div style={{ marginBottom: 14 }}>
              <div className="eyebrow">Multi-Source Inputs</div>
              <h2 className="section-heading">Observation Conditions Breakdown</h2>
              <p className="section-lead">Measured local environment, image diagnostics, and Skyfield ephemeris for {plan.location}</p>
            </div>

            <div className="grid-3">
              {/* 1. Ambient Light Conditions */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 13 }}>
                    <Sun size={16} color="#38bdf8" /> Ambient Light Conditions
                  </div>
                  <span className={`badge ${sensorLatest?.connection_status === 'connected' ? 'badge-success' : 'badge-muted'}`}>
                    {sensorLatest?.available ? sensorLatest.connection_status : 'Unavailable'}
                  </span>
                </div>
                <div className="font-display" style={{ fontSize: 24, fontWeight: 600, color: '#7dd3fc' }}>
                  {plan.metrics.ambient_lux !== null ? `${plan.metrics.ambient_lux.toFixed(3)} lux` : 'No sensor data'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                  {sensorLatest?.reading?.recorded_at
                    ? `Measured: ${formatTimestamp(sensorLatest.reading.recorded_at)}`
                    : 'Awaiting ESP32 + TSL2591 connection'}
                </div>
              </div>

              {/* 2. Air Quality */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 13 }}>
                    <Wind size={16} color="#a78bfa" /> Air Quality
                  </div>
                  <span className={`badge ${plan.metrics.aqi !== null ? 'badge-violet' : 'badge-muted'}`}>
                    {aqiLatest?.data_mode || 'unavailable'}
                  </span>
                </div>
                <div className="font-display" style={{ fontSize: 24, fontWeight: 600 }}>
                  {plan.metrics.aqi !== null ? `AQI ${Math.round(plan.metrics.aqi)}` : 'Unavailable'}
                  {plan.metrics.pm25 !== null && (
                    <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', marginLeft: 8 }}>
                      PM2.5 {plan.metrics.pm25.toFixed(1)} µg/m³
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                  Source: {plan.data_sources.air_quality}
                  {aqiLatest?.recorded_at && ' · ' + formatTimestamp(aqiLatest.recorded_at)}
                </div>
              </div>

              {/* 3. Sky Conditions */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 13 }}>
                    <Camera size={16} color="#34d399" /> Sky Conditions
                  </div>
                  <span className={`badge ${skyLatest ? 'badge-info' : 'badge-muted'}`}>
                    {skyLatest ? 'Analyzed' : 'No image'}
                  </span>
                </div>
                <div className="font-display" style={{ fontSize: 24, fontWeight: 600 }}>
                  {plan.metrics.estimated_cloud_cover_pct !== null
                    ? `${plan.metrics.estimated_cloud_cover_pct.toFixed(1)}% bright mask`
                    : 'Unavailable'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                  {skyLatest?.analyzed_at
                    ? `Image analyzed: ${formatTimestamp(skyLatest.analyzed_at)}`
                    : 'Upload a night-sky photo in Sky Analysis'}
                </div>
              </div>

              {/* 4. Lunar Conditions */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 13 }}>
                    <Moon size={16} color="#c4b5fd" /> Lunar Conditions
                  </div>
                  <span className="badge badge-info">Skyfield DE421</span>
                </div>
                <div className="font-display" style={{ fontSize: 21, fontWeight: 600 }}>
                  {plan.metrics.moon_phase}
                </div>
                <div className="mono" style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 6 }}>
                  Illumination: {plan.metrics.moon_illumination_pct.toFixed(1)}% · Alt: {plan.metrics.moon_altitude_deg.toFixed(1)}°
                </div>
              </div>

              {/* 5. Target Object */}
              <div className="card card-accent-blue span-2">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 13 }}>
                    <Sparkles size={16} color="#38bdf8" /> Target Object — {plan.target_object}
                  </div>
                  <span className={`badge ${targetObj?.is_above_horizon ? 'badge-success' : 'badge-warning'}`}>
                    {targetObj?.is_above_horizon ? 'Above Horizon' : 'Below Horizon'}
                  </span>
                </div>
                <div className="grid-4" style={{ gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Altitude</div>
                    <div className="font-display mono" style={{ fontSize: 20, fontWeight: 600, color: '#7dd3fc' }}>
                      {plan.metrics.target_altitude_deg.toFixed(2)}°
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Azimuth</div>
                    <div className="font-display mono" style={{ fontSize: 20, fontWeight: 600 }}>
                      {plan.metrics.target_azimuth_deg.toFixed(1)}° ({targetObj?.compass_dir})
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Rise Time</div>
                    <div className="mono" style={{ fontSize: 15, fontWeight: 600, marginTop: 3 }}>{fmtTime(targetObj?.rise_time)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Set Time</div>
                    <div className="mono" style={{ fontSize: 15, fontWeight: 600, marginTop: 3 }}>{fmtTime(targetObj?.set_time)}</div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 4. Prominent Observation Assessment Summary Panel */}
          <section className="card card-accent-violet">
            <div className="card-header">
              <div>
                <div className="eyebrow" style={{ color: 'var(--accent-violet)' }}>Synthesis Report</div>
                <div className="card-title" style={{ fontSize: 18 }}>
                  Observation Assessment — {plan.assessment_label}
                </div>
                <div className="card-subtitle">
                  Evaluated for {plan.target_object} at {plan.location} ({formatTimestamp(plan.observation_time_utc)})
                </div>
              </div>
              {plan.indicative_index !== null ? (
                <div style={{ textAlign: 'right' }}>
                  <div className="font-display mono" style={{ fontSize: 24, fontWeight: 600, color: '#c4b5fd' }}>
                    {plan.indicative_index} / 100
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Indicative Estimate Only</div>
                </div>
              ) : (
                <span className="badge badge-muted">Score Withheld (Insufficient Inputs)</span>
              )}
            </div>

            <div className="grid-2" style={{ gap: 16, marginBottom: 16 }}>
              <div style={{ padding: 14, borderRadius: 10, background: 'rgba(17, 29, 64, 0.54)', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8, color: 'var(--starlight)' }}>
                  Available Environmental &amp; Astronomical Factors ({availableFactors.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {availableFactors.map((f, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 9, fontSize: 12.5 }}>
                      {factorIcon(f.status)}
                      <div>
                        <strong>{f.category}:</strong>{' '}
                        <span style={{ color: 'var(--text-secondary)' }}>{f.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ padding: 14, borderRadius: 10, background: 'rgba(17, 29, 64, 0.54)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: '#fbbf24' }}>
                    Potential Observation Limitations ({limitationFactors.length})
                  </div>
                  {limitationFactors.length > 0 ? (
                    <ul style={{ paddingLeft: 18, fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {limitationFactors.map((f, i) => (
                        <li key={i}>{f.detail}</li>
                      ))}
                    </ul>
                  ) : (
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>No major environmental or horizon cautions among available inputs.</div>
                  )}
                </div>

                <div style={{ padding: 14, borderRadius: 10, background: 'rgba(17, 29, 64, 0.54)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--text-muted)' }}>
                    Missing / Unavailable Data ({missingFactors.length})
                  </div>
                  {missingFactors.length > 0 ? (
                    <ul style={{ paddingLeft: 18, fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {missingFactors.map((f, i) => (
                        <li key={i}>{f.detail}</li>
                      ))}
                    </ul>
                  ) : (
                    <div style={{ fontSize: 12.5, color: 'var(--status-success)' }}>All environmental and image inputs are available.</div>
                  )}
                </div>
              </div>
            </div>

            <div className="notice-banner">
              <Info size={16} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ fontSize: 12 }}>
                <strong>Methodology:</strong> {plan.formula_documentation}
              </div>
            </div>
          </section>

          {/* 5. Observation Timeline */}
          <section>
            <div style={{ marginBottom: 14 }}>
              <div className="eyebrow">Session Schedule</div>
              <h2 className="section-heading">Astronomical Observation Timeline</h2>
              <p className="section-lead">Key solar, twilight, lunar, and target events around your planned session</p>
            </div>

            <div className="grid-5">
              {timelineEvents.map((ev, idx) => (
                <div key={idx} className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge badge-info">{ev.kind}</span>
                    <Clock size={13} color="#7c90b2" />
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 2 }}>{ev.label}</div>
                  <div className="mono" style={{ fontSize: 14, fontWeight: 600, color: '#7dd3fc' }}>
                    {fmtTime(ev.time)}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {/* 6. Saved Observation Plans */}
      <section>
        <div style={{ marginBottom: 14 }}>
          <div className="eyebrow">Observatory Archive</div>
          <h2 className="section-heading">Saved Observation Plans ({savedPlans.length})</h2>
          <p className="section-lead">Previously archived session evaluations stored in SQLite</p>
        </div>

        {reviewedSaved && (
          <div className="card card-accent-blue" style={{ marginBottom: 16 }}>
            <div className="card-header">
              <div>
                <div className="card-title">
                  <BookmarkCheck size={16} color="#38bdf8" /> Reviewing Saved Plan — {reviewedSaved.target_object} ({reviewedSaved.location})
                </div>
                <div className="card-subtitle">
                  Planned Epoch: {formatTimestamp(reviewedSaved.observation_time)} · Saved: {formatTimestamp(reviewedSaved.created_at)}
                </div>
              </div>
              <button className="btn" onClick={() => setReviewedSaved(null)}>Close Review</button>
            </div>
            <div className="grid-4" style={{ gap: 10, marginBottom: 12 }}>
              <div style={{ padding: 10, borderRadius: 8, background: 'rgba(17, 29, 64, 0.54)', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Assessment</div>
                <div style={{ fontWeight: 600 }}>{reviewedSaved.assessment_label}</div>
              </div>
              <div style={{ padding: 10, borderRadius: 8, background: 'rgba(17, 29, 64, 0.54)', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Target Altitude</div>
                <div className="mono" style={{ fontWeight: 600, color: '#7dd3fc' }}>{reviewedSaved.target_altitude_deg?.toFixed(1) ?? '—'}°</div>
              </div>
              <div style={{ padding: 10, borderRadius: 8, background: 'rgba(17, 29, 64, 0.54)', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Ambient Lux / AQI</div>
                <div className="mono" style={{ fontWeight: 600 }}>
                  {reviewedSaved.ambient_lux !== null ? `${reviewedSaved.ambient_lux.toFixed(2)} lux` : 'N/A'} ·{' '}
                  {reviewedSaved.aqi !== null ? `AQI ${Math.round(reviewedSaved.aqi)}` : 'No AQI'}
                </div>
              </div>
              <div style={{ padding: 10, borderRadius: 8, background: 'rgba(17, 29, 64, 0.54)', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Moon / Cloud %</div>
                <div className="mono" style={{ fontWeight: 600 }}>
                  Moon {reviewedSaved.moon_illumination_pct?.toFixed(0) ?? '—'}% · Cloud {reviewedSaved.cloud_cover_pct !== null ? `${reviewedSaved.cloud_cover_pct.toFixed(1)}%` : 'N/A'}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {reviewedSaved.factors?.map((f, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5 }}>
                  {factorIcon(f.status)}
                  <span><strong>{f.category}:</strong> {f.detail}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {savedPlans.length > 0 ? (
          <div className="grid-3">
            {savedPlans.map((sp) => (
              <div key={sp.id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span className="font-display" style={{ fontSize: 16, fontWeight: 600 }}>{sp.target_object}</span>
                    <span className="badge badge-info">{sp.assessment_label}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>{sp.location}</div>
                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                    {formatTimestamp(sp.observation_time)}
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Alt {sp.target_altitude_deg?.toFixed(1) ?? '—'}° · {sp.indicative_index !== null ? `Idx ${sp.indicative_index}` : 'No score'}
                  </span>
                  <button className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setReviewedSaved(sp)}>
                    <FolderOpen size={13} /> Open &amp; Review
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={BookmarkCheck}
            title="No saved observation plans yet"
            description="Click Save Plan in the configuration panel above to archive an observation evaluation."
          />
        )}
      </section>
    </div>
  );
}
