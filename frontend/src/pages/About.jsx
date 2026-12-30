import React from 'react';
import './About.css';

function OrbitalMark() {
  return (
    <svg viewBox="0 0 200 200" className="about-orbit" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="aboutOrbGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(131, 197, 229, 0.22)" />
          <stop offset="55%" stopColor="rgba(139, 92, 246, 0.08)" />
          <stop offset="100%" stopColor="rgba(7, 9, 13, 0)" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="92" fill="url(#aboutOrbGlow)" />
      <circle cx="100" cy="100" r="68" stroke="rgba(148, 178, 224, 0.16)" strokeWidth="0.8" />
      <ellipse
        cx="100"
        cy="100"
        rx="82"
        ry="28"
        transform="rotate(-24 100 100)"
        stroke="rgba(196, 181, 253, 0.24)"
        strokeWidth="0.8"
      />
      <g className="about-orbit-ring">
        <circle
          cx="100"
          cy="100"
          r="50"
          stroke="rgba(131, 197, 229, 0.26)"
          strokeWidth="0.8"
          strokeDasharray="2 7"
        />
        <circle cx="100" cy="50" r="2.6" fill="#67e8f9" />
      </g>
      <circle cx="100" cy="100" r="14" stroke="rgba(226, 232, 240, 0.34)" strokeWidth="0.9" />
      <path
        d="M100 84 L102.3 97.7 L116 100 L102.3 102.3 L100 116 L97.7 102.3 L84 100 L97.7 97.7 Z"
        fill="#f1f5f9"
        fillOpacity="0.9"
      />
      <circle cx="154" cy="64" r="1.4" fill="#e2e8f0" fillOpacity="0.65" />
      <circle cx="48" cy="138" r="1.2" fill="#c4b5fd" fillOpacity="0.65" />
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
