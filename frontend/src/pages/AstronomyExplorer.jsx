import React, { useCallback, useEffect, useState } from 'react';
import { BookmarkPlus, Compass, Moon, RefreshCw, Sparkles, Sun, Sunrise, Sunset } from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import MoonPhaseSvg from '../components/MoonPhaseSvg';
import { InteractiveLineChart } from '../components/Charts';

const OBJECTS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];

const BODY_META = {
  Sun: { color: '#fbbf24', core: '#fef08a', rim: '#ea580c', type: 'G2V Main-Sequence Star' },
  Moon: { color: '#cbd5e1', core: '#f8fafc', rim: '#475569', type: 'Earth Natural Satellite' },
  Mercury: { color: '#94a3b8', core: '#e2e8f0', rim: '#334155', type: 'Terrestrial Planet' },
  Venus: { color: '#fde68a', core: '#fef9c3', rim: '#ca8a04', type: 'Terrestrial Planet' },
  Mars: { color: '#f87171', core: '#fecaca', rim: '#991b1b', type: 'Terrestrial Planet' },
  Jupiter: { color: '#38bdf8', core: '#bae6fd', rim: '#1d4ed8', type: 'Gas Giant' },
  Saturn: { color: '#fcd34d', core: '#fef3c7', rim: '#92400e', type: 'Ringed Gas Giant' },
  Uranus: { color: '#67e8f9', core: '#cffafe', rim: '#0e7490', type: 'Ice Giant' },
  Neptune: { color: '#60a5fa', core: '#bfdbfe', rim: '#1e3a8a', type: 'Ice Giant' },
};

function PlanetIllustration({ name, size = 44 }) {
  const m = BODY_META[name] || BODY_META.Jupiter;
  const uid = `p-${name}-${size}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" style={{ flexShrink: 0 }}>
      <defs>
        <radialGradient id={uid} cx="35%" cy="32%" r="70%">
          <stop offset="0%" stopColor={m.core} />
          <stop offset="55%" stopColor={m.color} />
          <stop offset="100%" stopColor={m.rim} />
        </radialGradient>
      </defs>
      {name === 'Sun' && <circle cx="32" cy="32" r="27" fill={m.core} fillOpacity="0.24" />}
      {name === 'Saturn' && (
        <ellipse
          cx="32"
          cy="32"
          rx="27"
          ry="8.5"
          transform="rotate(-20 32 32)"
          fill="none"
          stroke="#fcd34d"
          strokeOpacity="0.6"
          strokeWidth="4"
        />
      )}
      <circle cx="32" cy="32" r={name === 'Saturn' ? 15 : 18} fill={`url(#${uid})`} />
      {name === 'Jupiter' && (
        <>
          <path d="M 16 27 Q 32 24 48 27" fill="none" stroke="#ffffff" strokeOpacity="0.38" strokeWidth="2.2" />
          <path d="M 15 35 Q 32 32 49 35" fill="none" stroke="#0f172a" strokeOpacity="0.35" strokeWidth="2.4" />
        </>
      )}
      {name === 'Saturn' && (
        <path d="M 7 41 A 27 8.5 -20 0 0 57 23" fill="none" stroke="#fef3c7" strokeWidth="3" strokeLinecap="round" />
      )}
    </svg>
  );
}

function ExplorerHeroIllustration() {
  return (
    <svg viewBox="0 0 360 220" style={{ width: '100%', maxWidth: 340, display: 'block', margin: '0 auto' }} aria-hidden="true">
      <defs>
        <radialGradient id="expPlanet" cx="34%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#93c5fd" />
          <stop offset="45%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#1e1b4b" />
        </radialGradient>
        <radialGradient id="expGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.26" />
          <stop offset="60%" stopColor="#8b5cf6" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#050917" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="190" cy="110" r="102" fill="url(#expGlow)" />
      <polyline points="42,58 84,38 118,74 72,102" fill="none" stroke="rgba(125,211,252,0.3)" strokeWidth="1" strokeDasharray="3 3" />
      {[[42, 58], [84, 38], [118, 74], [72, 102], [308, 46], [326, 152], [272, 184]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i < 4 ? 2.2 : 1.6} fill="#e0f2fe" fillOpacity="0.78" />
      ))}
      <g className="orbital-spin-slow">
        <circle cx="190" cy="110" r="88" fill="none" stroke="rgba(56, 189, 248, 0.28)" strokeWidth="1" strokeDasharray="4 6" />
        <circle cx="190" cy="22" r="3.4" fill="#38bdf8" />
      </g>
      <ellipse cx="190" cy="110" rx="112" ry="34" transform="rotate(-18 190 110)" fill="none" stroke="rgba(167, 139, 250, 0.34)" strokeWidth="1.2" />
      <circle cx="190" cy="110" r="46" fill="url(#expPlanet)" />
      <path d="M 148 99 Q 190 91 232 103" fill="none" stroke="rgba(186,230,253,0.24)" strokeWidth="2.5" />
      <circle cx="104" cy="144" r="11" fill="#cbd5e1" stroke="rgba(125,211,252,0.45)" strokeWidth="1" />
    </svg>
  );
}

function CentralSkyDome({ objects = [], timeline = [], selectedName, onSelect }) {
  const [hoveredObj, setHoveredObj] = useState(null);
  const size = 440;
  const cx = size / 2;
  const cy = size / 2;
  const R = 172;

  const project = (alt, az) => {
    const clampedAlt = Math.max(0, Math.min(90, alt));
    const r = ((90 - clampedAlt) / 90) * R;
    const theta = ((az - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(theta),
      y: cy + r * Math.sin(theta),
    };
  };

  const arcSegments = [];
  let currentSeg = [];
  for (const pt of timeline) {
    if (pt.target_altitude_deg > 0) {
      currentSeg.push(project(pt.target_altitude_deg, pt.target_azimuth_deg));
    } else if (currentSeg.length) {
      arcSegments.push(currentSeg);
      currentSeg = [];
    }
  }
  if (currentSeg.length) arcSegments.push(currentSeg);

  const visible = objects.filter((o) => o.altitude_deg > 0);
  const starPoints = [
    [140, 110], [295, 92], [115, 255], [320, 270], [190, 140], [258, 175],
    [165, 305], [296, 200], [105, 175], [335, 158], [228, 72], [186, 265],
    [255, 315], [148, 212], [274, 128],
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="planetarium-lens" style={{ padding: 14 }}>
        <svg viewBox={`0 0 ${size} ${size}`} style={{ width: '100%', maxWidth: 440, display: 'block', margin: '0 auto' }}>
          <defs>
            <radialGradient id="domeDeep" cx="50%" cy="46%" r="54%">
              <stop offset="0%" stopColor="#13295c" />
              <stop offset="65%" stopColor="#081330" />
              <stop offset="100%" stopColor="#030714" />
            </radialGradient>
            <filter id="starPointGlow">
              <feGaussianBlur stdDeviation="2.4" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <circle cx={cx} cy={cy} r={R + 8} fill="none" stroke="rgba(125, 211, 252, 0.2)" strokeWidth="1" strokeDasharray="3 6" />
          <circle cx={cx} cy={cy} r={R} fill="url(#domeDeep)" stroke="rgba(96, 165, 250, 0.48)" strokeWidth="1.4" />

          {starPoints.map(([sx, sy], idx) => (
            <circle key={idx} cx={sx} cy={sy} r={idx % 3 === 0 ? 1.2 : 0.8} fill="#e0f2fe" fillOpacity="0.45" />
          ))}

          <circle cx={cx} cy={cy} r={(R * 2) / 3} fill="none" stroke="rgba(148, 163, 184, 0.2)" strokeDasharray="3 4" />
          <circle cx={cx} cy={cy} r={R / 3} fill="none" stroke="rgba(148, 163, 184, 0.2)" strokeDasharray="3 4" />
          <line x1={cx - R} y1={cy} x2={cx + R} y2={cy} stroke="rgba(148, 163, 184, 0.14)" />
          <line x1={cx} y1={cy - R} x2={cx} y2={cy + R} stroke="rgba(148, 163, 184, 0.14)" />
          <circle cx={cx} cy={cy} r="2.2" fill="rgba(125, 211, 252, 0.65)" />

          <text x={cx} y={cy - R - 14} textAnchor="middle" fill="#38bdf8" fontSize="11.5" fontWeight="700" fontFamily="Sora, sans-serif">N · 0°</text>
          <text x={cx + R + 20} y={cy + 4} textAnchor="middle" fill="#cbd5e1" fontSize="11.5" fontWeight="600">E · 90°</text>
          <text x={cx} y={cy + R + 20} textAnchor="middle" fill="#cbd5e1" fontSize="11.5" fontWeight="600">S · 180°</text>
          <text x={cx - R - 22} y={cy + 4} textAnchor="middle" fill="#cbd5e1" fontSize="11.5" fontWeight="600">W · 270°</text>

          <text x={cx + 5} y={cy - R / 3 - 4} fill="#94a3b8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">60°</text>
          <text x={cx + 5} y={cy - (R * 2) / 3 - 4} fill="#94a3b8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">30°</text>

          {arcSegments.map((seg, i) => {
            if (seg.length < 2) return null;
            const d = seg.map((p, k) => `${k === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
            return <path key={i} d={d} fill="none" stroke="rgba(56, 189, 248, 0.55)" strokeWidth="1.8" strokeDasharray="4 3" />;
          })}

          {visible.map((obj) => {
            const pt = project(obj.altitude_deg, obj.azimuth_deg);
            const isSel = obj.name === selectedName;
            const c = BODY_META[obj.name]?.core || '#7dd3fc';
            return (
              <g
                key={obj.name}
                style={{ cursor: 'pointer' }}
                onClick={() => onSelect?.(obj.name)}
                onMouseEnter={() => setHoveredObj(obj)}
                onMouseLeave={() => setHoveredObj(null)}
              >
                {isSel && (
                  <>
                    <circle cx={pt.x} cy={pt.y} r="15" fill={c} fillOpacity="0.16" />
                    <circle cx={pt.x} cy={pt.y} r="12" fill="none" stroke="#38bdf8" strokeWidth="1.3" strokeDasharray="2.5 2.5" />
                  </>
                )}
                <circle cx={pt.x} cy={pt.y} r={isSel ? 6.2 : 4.5} fill={c} filter="url(#starPointGlow)" />
                <text
                  x={pt.x + 10}
                  y={pt.y + 4}
                  fill={isSel ? '#ffffff' : '#cbd5e1'}
                  fontSize={isSel ? '12' : '10.5'}
                  fontWeight={isSel ? '700' : '500'}
                >
                  {obj.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-secondary)', minHeight: 20 }}>
        {hoveredObj ? (
          <span className="mono" style={{ color: '#7dd3fc', fontWeight: 600 }}>
            {hoveredObj.name}: Alt {hoveredObj.altitude_deg.toFixed(1)}° · Az {hoveredObj.azimuth_deg.toFixed(1)}° ({hoveredObj.compass_dir}) · {hoveredObj.distance_au} AU
          </span>
        ) : (
          <span>Dashed cyan arc traces {selectedName}&apos;s 24h Skyfield path above horizon · Click any visible body to focus</span>
        )}
      </div>
    </div>
  );
}

export default function AstronomyExplorer() {
  const { settings, notify } = useApp();
  const [target, setTarget] = useState('Jupiter');
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [locName, setLocName] = useState('');
  const [tz, setTz] = useState('');
  const [obsDateTime, setObsDateTime] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (settings && lat === '') {
      setLat(String(settings.latitude));
      setLon(String(settings.longitude));
      setLocName(settings.location_name);
      setTz(settings.timezone);
    }
  }, [settings, lat]);

  const fetchAstro = useCallback(
    async (saveRecord = false) => {
      setLoading(true);
      try {
        const params = { target_object: target, save_record: saveRecord };
        if (lat !== '' && lon !== '') {
          params.latitude = Number(lat);
          params.longitude = Number(lon);
        }
        if (locName) params.location = locName;
        if (tz) params.timezone = tz;
        if (obsDateTime) params.observation_time = new Date(obsDateTime).toISOString();

        const res = await api.getAstronomyConditions(params);
        setData(res);
        if (saveRecord) notify(`Saved Skyfield snapshot for ${target}.`, 'success');
      } catch (err) {
        notify(err.message || 'Skyfield calculation failed', 'error');
      } finally {
        setLoading(false);
      }
    },
    [target, lat, lon, locName, tz, obsDateTime, notify]
  );

  useEffect(() => {
    fetchAstro(false);
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps

  const fmtTime = (iso) => {
    if (!iso) return 'Does not occur';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const sel = data?.selected_object;
  const moonObj = data?.all_objects?.find((o) => o.name === 'Moon');
  const synodicAgeDays = data ? ((data.moon_phase_angle_deg / 360.0) * 29.530588).toFixed(1) : null;

  const eventsTimeline = data
    ? [
        { label: 'Astronomical Dawn', time: data.astronomical_twilight_start, icon: Sparkles, tone: 'violet' },
        { label: 'Nautical Dawn', time: data.nautical_twilight_start, icon: Compass, tone: 'info' },
        { label: 'Civil Dawn', time: data.civil_twilight_start, icon: Sunrise, tone: 'info' },
        { label: 'Sunrise', time: data.sunrise, icon: Sun, tone: 'warning' },
        { label: 'Sunset', time: data.sunset, icon: Sunset, tone: 'warning' },
        { label: 'Civil Dusk', time: data.civil_twilight_end, icon: Sunset, tone: 'info' },
        { label: 'Nautical Dusk', time: data.nautical_twilight_end, icon: Compass, tone: 'info' },
        { label: 'Astronomical Night', time: data.astronomical_twilight_end, icon: Moon, tone: 'violet' },
      ]
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
      {/* 1. Hero Section */}
      <section className="hero-panel">
        <div className="hero-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="eyebrow">Skyfield JPL DE421 Ephemeris</span>
            <h1 className="font-display" style={{ fontSize: 'clamp(26px, 3vw, 34px)', fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.15 }}>
              ASTRONOMY EXPLORER
            </h1>
            <p style={{ fontSize: 16, fontWeight: 500, color: '#93c5fd' }}>
              Discover the celestial world around you.
            </p>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', maxWidth: 560 }}>
              Real-time topocentric coordinates, planetary rise and transit windows, lunar illumination, and
              astronomical twilight phases computed directly from JPL ephemerides for your observing site.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              <span className="badge badge-info">9 Solar System Bodies</span>
              <span className="badge badge-violet">Civil · Nautical · Astronomical Twilight</span>
            </div>
          </div>
          <ExplorerHeroIllustration />
        </div>
      </section>

      {/* 2. Observer Configuration Bar */}
      <div className="card card-accent-blue">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 14, alignItems: 'end' }}>
          <div className="field">
            <label htmlFor="astro-target">Selected Celestial Object</label>
            <select id="astro-target" className="select" value={target} onChange={(e) => setTarget(e.target.value)}>
              {OBJECTS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="astro-loc">Observing Site</label>
            <input id="astro-loc" className="input" value={locName} onChange={(e) => setLocName(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="astro-lat">Latitude (°)</label>
            <input id="astro-lat" className="input mono" type="number" step="0.0001" min="-90" max="90" value={lat} onChange={(e) => setLat(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="astro-lon">Longitude (°)</label>
            <input id="astro-lon" className="input mono" type="number" step="0.0001" min="-180" max="180" value={lon} onChange={(e) => setLon(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="astro-dt">Epoch (blank = Now)</label>
            <input id="astro-dt" className="input" type="datetime-local" value={obsDateTime} onChange={(e) => setObsDateTime(e.target.value)} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary" onClick={() => fetchAstro(false)} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'spin' : ''} /> Compute
            </button>
            <button className="btn" onClick={() => fetchAstro(true)} disabled={loading} title="Save snapshot to SQLite">
              <BookmarkPlus size={14} /> Save
            </button>
          </div>
        </div>
      </div>

      {data && (
        <>
          {/* 3. Large Central Celestial Visualization + Selected Object Info Panel */}
          <section>
            <div style={{ marginBottom: 14 }}>
              <div className="eyebrow">Interactive Sky Dome</div>
              <h2 className="section-heading">Celestial Sky Map &amp; Target Telemetry</h2>
              <p className="section-lead">
                Topocentric projection for {data.location} ({data.latitude.toFixed(3)}°, {data.longitude.toFixed(3)}°)
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20, alignItems: 'stretch' }}>
              <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <CentralSkyDome
                  objects={data.all_objects}
                  timeline={data.altitude_timeline}
                  selectedName={sel.name}
                  onSelect={(name) => setTarget(name)}
                />
              </div>

              <div className="card card-accent-blue" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span className="badge badge-info"><Sparkles size={12} /> {data.ephemeris_source}</span>
                    <span className={`badge ${sel.is_above_horizon ? 'badge-success' : 'badge-warning'}`}>
                      {sel.is_above_horizon ? 'Above Horizon' : 'Below Horizon'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 18 }}>
                    <PlanetIllustration name={sel.name} size={58} />
                    <div>
                      <h3 className="font-display" style={{ fontSize: 28, fontWeight: 600, lineHeight: 1.1 }}>{sel.name}</h3>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>{BODY_META[sel.name]?.type}</div>
                    </div>
                  </div>

                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 10 }}>{sel.visibility_note}</p>
                </div>

                <div className="grid-2" style={{ gap: 12 }}>
                  <div style={{ padding: 14, borderRadius: 10, background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.24)' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>Altitude</div>
                    <div className="font-display" style={{ fontSize: 26, fontWeight: 600, color: '#7dd3fc' }}>
                      {sel.altitude_deg.toFixed(2)}°
                    </div>
                  </div>
                  <div style={{ padding: 14, borderRadius: 10, background: 'rgba(139, 92, 246, 0.08)', border: '1px solid rgba(139, 92, 246, 0.24)' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>Azimuth</div>
                    <div className="font-display" style={{ fontSize: 26, fontWeight: 600, color: 'var(--starlight)' }}>
                      {sel.azimuth_deg.toFixed(1)}° <span style={{ fontSize: 14, color: '#c4b5fd' }}>{sel.compass_dir}</span>
                    </div>
                  </div>
                </div>

                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 7, fontSize: 12.5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Rise Time</span>
                    <span className="mono" style={{ fontWeight: 600 }}>{fmtTime(sel.rise_time)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Upper Transit</span>
                    <span className="mono" style={{ fontWeight: 600 }}>
                      {fmtTime(sel.transit_time)}
                      {sel.transit_altitude_deg !== null ? ` (max ${sel.transit_altitude_deg.toFixed(1)}°)` : ''}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Set Time</span>
                    <span className="mono" style={{ fontWeight: 600 }}>{fmtTime(sel.set_time)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Topocentric Distance</span>
                    <span className="mono" style={{ fontWeight: 600 }}>{sel.distance_au} AU</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 4. Celestial Overview — All 9 Solar System Cards */}
          <section>
            <div style={{ marginBottom: 14 }}>
              <div className="eyebrow">Solar System Ephemeris</div>
              <h2 className="section-heading">Celestial Overview</h2>
              <p className="section-lead">Click any celestial body card to inspect its position and orbital curve</p>
            </div>

            <div className="grid-3">
              {data.all_objects.map((o) => {
                const isSelected = o.name === sel.name;
                return (
                  <div
                    key={o.name}
                    className={`card ${isSelected ? 'card-accent-blue' : ''}`}
                    onClick={() => setTarget(o.name)}
                    style={{
                      cursor: 'pointer',
                      borderWidth: isSelected ? 1.5 : 1,
                      borderColor: isSelected ? 'var(--accent-cyan)' : undefined,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                        <PlanetIllustration name={o.name} size={42} />
                        <div>
                          <div className="font-display" style={{ fontSize: 16, fontWeight: 600 }}>{o.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{BODY_META[o.name]?.type}</div>
                        </div>
                      </div>
                      <span className={`badge ${o.is_above_horizon ? 'badge-success' : 'badge-muted'}`}>
                        {o.is_above_horizon ? 'Visible' : 'Below Horizon'}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, padding: '10px 12px', borderRadius: 9, background: 'rgba(17, 29, 64, 0.52)', border: '1px solid var(--border-subtle)' }}>
                      <div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Altitude</div>
                        <div className="mono" style={{ fontSize: 14, fontWeight: 600, color: '#7dd3fc' }}>{o.altitude_deg.toFixed(1)}°</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Azimuth</div>
                        <div className="mono" style={{ fontSize: 14, fontWeight: 600 }}>{o.azimuth_deg.toFixed(0)}° {o.compass_dir}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Rise</div>
                        <div className="mono" style={{ fontSize: 12.5 }}>{fmtTime(o.rise_time)}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Set</div>
                        <div className="mono" style={{ fontSize: 12.5 }}>{fmtTime(o.set_time)}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 5. Dedicated Lunar Information Section */}
          <section>
            <div style={{ marginBottom: 14 }}>
              <div className="eyebrow">Lunar Telemetry</div>
              <h2 className="section-heading">Moon Phase &amp; Ephemeris</h2>
            </div>

            <div className="card card-accent-violet">
              <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 28, alignItems: 'center' }} className="lunar-grid">
                <div className="planetarium-lens" style={{ padding: 18, display: 'grid', placeItems: 'center' }}>
                  <MoonPhaseSvg phaseAngle={data.moon_phase_angle_deg} illumination={data.moon_illumination_pct} size={146} />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <div className="eyebrow" style={{ color: 'var(--accent-violet)' }}>Current Lunar Phase</div>
                      <h3 className="font-display" style={{ fontSize: 24, fontWeight: 600, marginTop: 2 }}>{data.moon_phase_name}</h3>
                    </div>
                    <span className="badge badge-violet">Phase Angle {data.moon_phase_angle_deg.toFixed(1)}°</span>
                  </div>

                  <div className="grid-5">
                    <div style={{ padding: 12, borderRadius: 10, background: 'rgba(139, 92, 246, 0.08)', border: '1px solid rgba(139, 92, 246, 0.24)' }}>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Illumination</div>
                      <div className="font-display mono" style={{ fontSize: 20, fontWeight: 600, color: '#c4b5fd' }}>
                        {data.moon_illumination_pct.toFixed(1)}%
                      </div>
                    </div>
                    <div style={{ padding: 12, borderRadius: 10, background: 'rgba(17, 29, 64, 0.55)', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Moon Age (Synodic)</div>
                      <div className="font-display mono" style={{ fontSize: 20, fontWeight: 600 }}>
                        {synodicAgeDays} d
                      </div>
                    </div>
                    <div style={{ padding: 12, borderRadius: 10, background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.24)' }}>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Moon Altitude</div>
                      <div className="font-display mono" style={{ fontSize: 20, fontWeight: 600, color: '#7dd3fc' }}>
                        {data.moon_altitude_deg.toFixed(1)}°
                      </div>
                    </div>
                    <div style={{ padding: 12, borderRadius: 10, background: 'rgba(17, 29, 64, 0.55)', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Moonrise</div>
                      <div className="mono" style={{ fontSize: 15, fontWeight: 600, marginTop: 4 }}>
                        {fmtTime(moonObj?.rise_time)}
                      </div>
                    </div>
                    <div style={{ padding: 12, borderRadius: 10, background: 'rgba(17, 29, 64, 0.55)', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Moonset</div>
                      <div className="mono" style={{ fontSize: 15, fontWeight: 600, marginTop: 4 }}>
                        {fmtTime(moonObj?.set_time)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 6. Astronomical Events Timeline & 24h Curve */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <div className="eyebrow">Diurnal Schedule</div>
              <h2 className="section-heading">Astronomical Events &amp; Twilight Timeline</h2>
              <p className="section-lead">Solar twilight transitions and {sel.name} rise/transit/set schedule</p>
            </div>

            <div className="grid-4">
              {eventsTimeline.map((ev) => {
                const Icon = ev.icon;
                return (
                  <div key={ev.label} className="card" style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 9,
                        display: 'grid',
                        placeItems: 'center',
                        background: ev.tone === 'violet' ? 'rgba(139, 92, 246, 0.16)' : ev.tone === 'warning' ? 'rgba(251, 191, 36, 0.14)' : 'rgba(56, 189, 248, 0.14)',
                        border: `1px solid ${ev.tone === 'violet' ? 'rgba(139, 92, 246, 0.34)' : ev.tone === 'warning' ? 'rgba(251, 191, 36, 0.32)' : 'rgba(56, 189, 248, 0.32)'}`,
                        color: ev.tone === 'violet' ? '#c4b5fd' : ev.tone === 'warning' ? '#fde68a' : '#7dd3fc',
                        flexShrink: 0,
                      }}
                    >
                      <Icon size={17} />
                    </div>
                    <div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 500 }}>{ev.label}</div>
                      <div className="mono" style={{ fontSize: 15, fontWeight: 600, marginTop: 1 }}>{fmtTime(ev.time)}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">24-Hour Altitude Ephemeris — {sel.name}, Moon &amp; Sun</div>
                  <div className="card-subtitle">Calculated topocentric altitude ({data.timezone})</div>
                </div>
                <span className={`badge ${data.is_astronomical_night ? 'badge-violet' : 'badge-info'}`}>
                  {data.is_astronomical_night ? 'Astronomical Night Active' : 'Twilight / Daylight'}
                </span>
              </div>
              <InteractiveLineChart
                data={data.altitude_timeline}
                xKey="hour_label"
                zeroLine
                unit="°"
                height={250}
                series={[
                  { key: 'target_altitude_deg', label: `${sel.name} Alt`, color: '#38bdf8' },
                  { key: 'moon_altitude_deg', label: 'Moon Alt', color: '#a78bfa' },
                  { key: 'sun_altitude_deg', label: 'Sun Alt', color: '#fbbf24' },
                ]}
              />
            </div>
          </section>
        </>
      )}
    </div>
  );
}
