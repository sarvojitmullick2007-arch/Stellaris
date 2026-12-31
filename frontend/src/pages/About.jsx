import React from 'react';
import './About.css';

function OrbitalMark() {
  return (
    <svg viewBox="0 0 240 240" className="about-orbit" aria-hidden="true">
      <defs>
        <clipPath id="aboutEarthClip"><circle cx="120" cy="120" r="98" /></clipPath>
        <radialGradient id="aboutEarthShade" cx="28%" cy="25%" r="82%">
          <stop offset="0%" stopColor="#c3e6ff" stopOpacity="0.06" />
          <stop offset="45%" stopColor="#07090d" stopOpacity="0" />
          <stop offset="80%" stopColor="#07090d" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#07090d" stopOpacity="0.9" />
        </radialGradient>
      </defs>
      <image href="/earth-blue-marble.jpg" x="5" y="5" width="230" height="230" clipPath="url(#aboutEarthClip)" />
      <circle cx="120" cy="120" r="98" fill="url(#aboutEarthShade)" />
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
