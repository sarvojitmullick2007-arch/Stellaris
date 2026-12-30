import React from 'react';
import {
  BarChart3,
  BookOpen,
  Camera,
  Compass,
  Cpu,
  Database,
  FlaskConical,
  Globe2,
  GraduationCap,
  Layers,
  Moon,
  Radio,
  Server,
  ShieldCheck,
  Sparkles,
  Sun,
  Telescope,
  Wifi,
  Wind,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

function AboutHeroIllustration() {
  return (
    <svg viewBox="0 0 360 240" style={{ width: '100%', maxWidth: 340, display: 'block', margin: '0 auto' }} aria-hidden="true">
      <defs>
        <clipPath id="aboutEarthClip"><circle cx="185" cy="120" r="70" /></clipPath>
        <radialGradient id="aboutPlanet" cx="35%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#93c5fd" />
          <stop offset="48%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#1e1b4b" />
        </radialGradient>
        <radialGradient id="aboutAura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.26" />
          <stop offset="65%" stopColor="#8b5cf6" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#050917" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="185" cy="120" r="108" fill="url(#aboutAura)" />
      <g className="orbital-spin-slow">
        <circle cx="185" cy="120" r="95" fill="none" stroke="rgba(56, 189, 248, 0.28)" strokeWidth="1" strokeDasharray="4 5" />
        <circle cx="185" cy="25" r="3.5" fill="#38bdf8" />
      </g>
      <ellipse cx="185" cy="120" rx="124" ry="38" transform="rotate(-18 185 120)" fill="none" stroke="rgba(167, 139, 250, 0.34)" strokeWidth="1.2" />
      <circle cx="185" cy="120" r="72" fill="#75cfff" fillOpacity="0.2" />
      <image href="/earth-blue-marble.jpg" x="115" y="50" width="140" height="140" preserveAspectRatio="xMidYMid slice" clipPath="url(#aboutEarthClip)" />
      <circle cx="185" cy="120" r="70" fill="none" stroke="#a5dfff" strokeOpacity="0.4" strokeWidth="0.8" />
      <circle cx="88" cy="152" r="12" fill="#cbd5e1" stroke="rgba(125,211,252,0.45)" strokeWidth="1" />
      {[[54, 52], [96, 36], [308, 48], [326, 166], [280, 198], [62, 194]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 2 === 0 ? 2 : 1.4} fill="#e0f2fe" fillOpacity="0.72" />
      ))}
    </svg>
  );
}

const TECH_STACK = [
  { name: 'ESP32', role: 'Microcontroller', desc: 'Low-power Wi-Fi SoC reading I2C ambient telemetry and transmitting JSON packets.', icon: Cpu, tone: 'cyan' },
  { name: 'TSL2591', role: 'Light Sensor', desc: 'High-dynamic-range broadband & infrared photodiode sensor measuring local lux.', icon: Sun, tone: 'cyan' },
  { name: 'Python', role: 'Core Runtime', desc: 'Scientific backend orchestrating telemetry pipelines, ephemeris math, and imaging.', icon: FlaskConical, tone: 'violet' },
  { name: 'FastAPI', role: 'Backend API', desc: 'High-performance asynchronous REST and WebSocket server with OpenAPI docs.', icon: Server, tone: 'cyan' },
  { name: 'SQLite', role: 'Persistence', desc: 'Lightweight relational storage for sensor history, AQI logs, sky metrics, and plans.', icon: Database, tone: 'violet' },
  { name: 'OpenCV', role: 'Image Processing', desc: 'Evaluates smartphone night-sky photos for brightness, contrast, and cloud masks.', icon: Camera, tone: 'emerald' },
  { name: 'Skyfield', role: 'Astronomy Engine', desc: 'Computes JPL DE421 planetary positions, lunar phases, twilights, and rise/set times.', icon: Sparkles, tone: 'violet' },
  { name: 'React + Vite / Streamlit', role: 'Interface Layer', desc: 'Modern responsive web observatory UI, compatible with Python/Streamlit tooling.', icon: Layers, tone: 'cyan' },
];

const WORKFLOW_STEPS = [
  { step: '01', title: 'Environmental Sensing', desc: 'ESP32 samples local ambient illuminance in lux via the I2C TSL2591 sensor.', icon: Sun },
  { step: '02', title: 'Wireless Data Transmission', desc: 'Telemetry packets stream over Wi-Fi to FastAPI and persist in SQLite.', icon: Wifi },
  { step: '03', title: 'Air-Quality Integration', desc: 'CPCB / public feeds or verified manual station logs provide AQI and PM2.5.', icon: Wind },
  { step: '04', title: 'Night-Sky Image Analysis', desc: 'Smartphone photos undergo OpenCV brightness, contrast, and cloud-mask checks.', icon: Camera },
  { step: '05', title: 'Astronomical Calculations', desc: 'Skyfield DE421 resolves target altitudes, twilight windows, and lunar phase.', icon: Sparkles },
  { step: '06', title: 'Unified Observation Dashboard', desc: 'All metrics combine transparently in the Planner, Charts, and PDF/CSV Reports.', icon: Compass },
];

const CAPABILITIES = [
  { title: 'Ambient Light Monitoring', desc: 'Real-time local lux streaming, device heartbeats, and clearly labelled demo mode.', icon: Sun },
  { title: 'AQI & PM2.5 Integration', desc: 'Indian CPCB NAQI categorization distinguishing live, cached, manual, and unavailable data.', icon: Wind },
  { title: 'Night-Sky Image Analysis', desc: 'OpenCV photometric metrics with original vs. processed wipe-slider inspection.', icon: Camera },
  { title: 'Planetary Position Calculations', desc: 'Topocentric altitude, azimuth, distance, rise, transit, and set for 9 Solar System bodies.', icon: Telescope },
  { title: 'Lunar Information', desc: 'Illumination percentage, phase angle, synodic age, moonrise, moonset, and sky altitude.', icon: Moon },
  { title: 'Observation Planning', desc: 'Multi-source session synthesis documenting contributing factors and missing data.', icon: Compass },
  { title: 'Historical Environmental Records', desc: 'Date-range and location-filtered SQLite records with direct CSV export.', icon: Database },
  { title: 'Data Visualization & Reporting', desc: 'Interactive telemetry charts, sky domes, and ReportLab PDF / CSV summaries.', icon: BarChart3 },
];

const IMPACT_PILLARS = [
  { title: 'Astronomy Education', desc: 'Helps students link atmospheric clarity, twilight phases, and planetary motion.', icon: GraduationCap },
  { title: 'Environmental Awareness', desc: 'Visualizes how particulate pollution (PM2.5) and urban glare affect night skies.', icon: Globe2 },
  { title: 'Amateur Astronomy', desc: 'Supports backyard observers in timing planetary transits and dark-sky windows.', icon: Telescope },
  { title: 'Scientific Observation', desc: 'Separates direct sensor readings, ephemeris math, and indicative estimates.', icon: ShieldCheck },
  { title: 'Research Opportunities', desc: 'Builds an exportable longitudinal archive of local lux, AQI, and sky frames.', icon: BookOpen },
];

export default function About() {
  const { setActivePage } = useApp();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {/* 1. Hero Section */}
      <section className="hero-panel">
        <div className="hero-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="eyebrow">AN AQI-INTEGRATED INTELLIGENT ASTRONOMICAL OBSERVATION SYSTEM</div>
            <h1 className="font-display" style={{ fontSize: 'clamp(28px, 3.2vw, 38px)', fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.12 }}>
              STELLARIS
            </h1>
            <p style={{ fontSize: 17, fontWeight: 500, color: '#93c5fd' }}>
              Bridging environmental sensing and astronomical exploration.
            </p>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', maxWidth: 600 }}>
              A unified observatory intelligence platform combining ESP32 ambient light hardware, CPCB air-quality
              indicators, OpenCV smartphone astrophotography diagnostics, and Skyfield ephemeris astronomy.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
              <button className="btn btn-primary" onClick={() => setActivePage('astronomy')}>
                <Sparkles size={15} /> Open Astronomy Explorer
              </button>
              <button className="btn" onClick={() => setActivePage('planner')}>
                <Compass size={15} color="#38bdf8" /> Launch Observation Planner
              </button>
            </div>
          </div>
          <AboutHeroIllustration />
        </div>
      </section>

      {/* 2. Project Introduction & Our Vision */}
      <section className="grid-2">
        <div className="card card-accent-blue">
          <div className="eyebrow" style={{ marginBottom: 6 }}>Project Introduction</div>
          <h2 className="section-heading" style={{ marginBottom: 10 }}>Hardware Sensing Meets Celestial Software</h2>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
            STELLARIS combines hardware-based environmental sensing (ESP32 + TSL2591 over Wi-Fi) with software-driven
            astronomical analysis (Skyfield DE421, OpenCV night-sky image processing, and CPCB AQI integration) to help
            observers evaluate real-world night-sky observing conditions from a single coherent interface.
          </p>
        </div>

        <div className="card card-accent-violet">
          <div className="eyebrow" style={{ color: 'var(--accent-violet)', marginBottom: 6 }}>Our Vision</div>
          <h2 className="section-heading" style={{ marginBottom: 10 }}>Accessible, Scientifically Honest Observation</h2>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
            To bring environmental information, local light measurements, night-sky image analysis, and astronomical
            calculations together in one accessible observation platform—while upholding strict scientific honesty
            between measured hardware data, computed ephemerides, and indicative estimates.
          </p>
        </div>
      </section>

      {/* 3. Technology Stack */}
      <section>
        <div style={{ marginBottom: 16 }}>
          <div className="eyebrow">Architecture</div>
          <h2 className="section-heading">Technology Stack</h2>
          <p className="section-lead">End-to-end embedded hardware, backend intelligence, and web visualization</p>
        </div>

        <div className="grid-4">
          {TECH_STACK.map((t) => {
            const Icon = t.icon;
            return (
              <div key={t.name} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 9,
                      display: 'grid',
                      placeItems: 'center',
                      background: t.tone === 'violet' ? 'rgba(139, 92, 246, 0.16)' : t.tone === 'emerald' ? 'rgba(52, 211, 153, 0.14)' : 'rgba(56, 189, 248, 0.14)',
                      border: `1px solid ${t.tone === 'violet' ? 'rgba(139, 92, 246, 0.34)' : t.tone === 'emerald' ? 'rgba(52, 211, 153, 0.3)' : 'rgba(56, 189, 248, 0.32)'}`,
                      color: t.tone === 'violet' ? '#c4b5fd' : t.tone === 'emerald' ? '#6ee7b7' : '#7dd3fc',
                    }}
                  >
                    <Icon size={18} />
                  </div>
                  <span className="badge badge-muted">{t.role}</span>
                </div>
                <div className="font-display" style={{ fontSize: 16, fontWeight: 600 }}>{t.name}</div>
                <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{t.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. How STELLARIS Works */}
      <section>
        <div style={{ marginBottom: 16 }}>
          <div className="eyebrow">End-to-End Pipeline</div>
          <h2 className="section-heading">How STELLARIS Works</h2>
          <p className="section-lead">Six coordinated stages from physical photons to actionable observation insights</p>
        </div>

        <div className="grid-3">
          {WORKFLOW_STEPS.map((w) => {
            const Icon = w.icon;
            return (
              <div key={w.step} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: '#7dd3fc', background: 'rgba(56, 189, 248, 0.14)', border: '1px solid rgba(56, 189, 248, 0.3)', padding: '3px 9px', borderRadius: 6 }}>
                    STEP {w.step}
                  </span>
                  <Icon size={17} color="#a78bfa" />
                </div>
                <div className="font-display" style={{ fontSize: 15.5, fontWeight: 600 }}>{w.title}</div>
                <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{w.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Project Capabilities */}
      <section>
        <div style={{ marginBottom: 16 }}>
          <div className="eyebrow">Core Features</div>
          <h2 className="section-heading">Project Capabilities</h2>
        </div>

        <div className="grid-4">
          {CAPABILITIES.map((c) => {
            const Icon = c.icon;
            return (
              <div key={c.title} className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 13.5 }}>
                  <Icon size={16} color="#38bdf8" />
                  <span>{c.title}</span>
                </div>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{c.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Project Impact */}
      <section>
        <div style={{ marginBottom: 16 }}>
          <div className="eyebrow">Broader Significance</div>
          <h2 className="section-heading">Project Impact</h2>
        </div>

        <div className="grid-5">
          {IMPACT_PILLARS.map((p) => {
            const Icon = p.icon;
            return (
              <div key={p.title} className="card card-accent-violet" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Icon size={18} color="#a78bfa" />
                <div className="font-display" style={{ fontSize: 14, fontWeight: 600 }}>{p.title}</div>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{p.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 7. Scientific Integrity Commitments */}
      <section className="card">
        <div className="card-title" style={{ marginBottom: 10 }}>
          <ShieldCheck size={17} color="#4ade80" /> Scientific Integrity Standards
        </div>
        <ul style={{ paddingLeft: 20, fontSize: 13, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <li>TSL2591 readings measure local ambient illuminance in lux and are never converted into calibrated SQM magnitudes.</li>
          <li>CPCB AQI and PM2.5 represent particulate air-quality indicators, not direct cloud cover or seeing measurements.</li>
          <li>Offline ESP32 hardware and unavailable external AQI feeds are never fabricated with placeholder readings.</li>
          <li>OpenCV cloud estimates and Observation Planner indicative indices document their assumptions transparently.</li>
        </ul>
      </section>

      {/* 8. Footer */}
      <footer className="card card-accent-blue">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 20 }}>
          <div style={{ maxWidth: 420 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <div className="brand-mark" style={{ width: 32, height: 32 }}>
                <Radio size={15} color="#38bdf8" />
              </div>
              <div>
                <div className="font-display" style={{ fontWeight: 700, letterSpacing: '0.12em', fontSize: 14 }}>STELLARIS</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>AQI-Integrated Intelligent Astronomical Observation System</div>
              </div>
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Combining ESP32 + TSL2591 telemetry, CPCB air quality, OpenCV sky image analysis, and Skyfield DE421
              ephemeris calculations in one unified deep-space observatory platform.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 8 }}>
                Navigation
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {[
                  ['overview', 'Overview'],
                  ['astronomy', 'Astronomy Explorer'],
                  ['planner', 'Observation Planner'],
                  ['live', 'Live Monitoring'],
                  ['sky', 'Sky Analysis'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setActivePage(id)}
                    style={{ background: 'none', border: 'none', textAlign: 'left', color: '#7dd3fc', cursor: 'pointer', fontSize: 12.5, padding: '2px 0' }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 8 }}>
                Technology
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span>FastAPI + SQLite Backend</span>
                <span>Skyfield JPL DE421 Ephemeris</span>
                <span>OpenCV Photometric Pipeline</span>
                <span>ESP32 + TSL2591 Wi-Fi Telemetry</span>
                <span>React + Vite Observatory UI</span>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
