import React from 'react';
import './About.css';

function OrbitalMark() {
  return (
    <svg viewBox="0 0 200 200" className="about-orbit" fill="none" aria-hidden="true">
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

const STEPS = [
  {
    num: '01',
    title: 'Hardware Sensing',
    desc: 'An ESP32 node reads local ambient light in lux through a TSL2591 sensor and transmits timestamped telemetry over Wi-Fi.',
  },
  {
    num: '02',
    title: 'AQI Integration',
    desc: 'Air-quality and PM2.5 readings provide atmospheric context alongside night-sky photo checks for brightness and cloud cover.',
  },
  {
    num: '03',
    title: 'Astronomical Analysis',
    desc: 'Calculated ephemerides resolve planetary altitudes, twilight windows, and lunar phases so sessions are planned from real data.',
  },
];

const CORE_TECH = [
  {
    name: 'ESP32',
    desc: 'Wi-Fi microcontroller streaming live environmental readings to the backend.',
  },
  {
    name: 'TSL2591 Light Sensing',
    desc: 'High-dynamic-range photodiode capturing local ambient illuminance in lux.',
  },
  {
    name: 'Python',
    desc: 'Powers the FastAPI server, SQLite archive, and image analysis pipeline.',
  },
  {
    name: 'Astronomical Data Processing',
    desc: 'Skyfield JPL DE421 ephemeris engine for celestial mechanics and twilight timing.',
  },
];

export default function About() {
  return (
    <article className="about-page">
      {/* 1. About STELLARIS */}
      <header className="about-hero">
        <div>
          <div className="about-eyebrow">About STELLARIS</div>
          <h1 className="about-title">STELLARIS</h1>
          <div className="about-tagline">Into the Infinity.</div>
          <p className="about-lead">
            STELLARIS is an intelligent astronomical observation platform that brings together local
            ambient light sensing, air-quality context, and celestial mechanics in one calm,
            scientific workspace.
          </p>
        </div>
        <OrbitalMark />
      </header>

      {/* 2. Our Purpose */}
      <section className="about-band" aria-labelledby="about-purpose">
        <h2 id="about-purpose" className="about-band-label">Our Purpose</h2>
        <p className="about-band-copy">
          Clear skies depend on more than star charts. By pairing environmental monitoring with
          astronomical calculations, STELLARIS helps observers understand how local light and air
          quality shape each night—clearly separating measured readings from estimates.
        </p>
      </section>

      {/* 3. How It Works */}
      <section className="about-band" aria-labelledby="about-how">
        <h2 id="about-how" className="about-band-label">How It Works</h2>
        <div className="about-steps">
          {STEPS.map((s) => (
            <div key={s.num} className="about-step">
              <span className="about-step-num">{s.num}</span>
              <div>
                <div className="about-step-title">{s.title}</div>
                <p className="about-step-desc">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Core Technology */}
      <section className="about-band" aria-labelledby="about-tech">
        <h2 id="about-tech" className="about-band-label">Core Technology</h2>
        <div className="about-tech-grid">
          {CORE_TECH.map((t) => (
            <div key={t.name} className="about-tech-item">
              <div className="about-tech-name">{t.name}</div>
              <p className="about-tech-desc">{t.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </article>
  );
}
