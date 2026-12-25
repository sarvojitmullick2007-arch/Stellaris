import React, { useId } from 'react';

/**
 * High-detail astronomical SVG Moon visualization driven by Skyfield phaseAngle & illumination.
 */
export default function MoonPhaseSvg({ phaseAngle = 0, illumination = 0, size = 112 }) {
  const uid = useId().replace(/:/g, '');
  const rad = (phaseAngle * Math.PI) / 180;
  const rx = Math.abs(Math.cos(rad)) * 36;
  const waxing = phaseAngle <= 180;

  let litPath = '';
  if (illumination <= 1) {
    litPath = '';
  } else if (illumination >= 99) {
    litPath = 'M 50 14 A 36 36 0 1 1 50 86 A 36 36 0 1 1 50 14 Z';
  } else if (waxing) {
    const tSweep = phaseAngle < 90 ? 0 : 1;
    litPath = `M 50 14 A 36 36 0 0 1 50 86 A ${rx} 36 0 0 ${tSweep} 50 14 Z`;
  } else {
    const tSweep = phaseAngle < 270 ? 0 : 1;
    litPath = `M 50 14 A 36 36 0 0 0 50 86 A ${rx} 36 0 0 ${tSweep ? 0 : 1} 50 14 Z`;
  }

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-label={`Moon ${illumination}% illuminated`}>
      <defs>
        <radialGradient id={`halo-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="52%" stopColor="#38bdf8" stopOpacity="0.22" />
          <stop offset="78%" stopColor="#8b5cf6" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`lit-${uid}`} cx="38%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#dbeafe" />
          <stop offset="100%" stopColor="#94a3b8" />
        </radialGradient>
        <radialGradient id={`earthshine-${uid}`} cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#172554" />
          <stop offset="100%" stopColor="#070d1f" />
        </radialGradient>
        <clipPath id={`moonclip-${uid}`}>
          <circle cx="50" cy="50" r="36" />
        </clipPath>
      </defs>

      {/* Atmospheric celestial halo */}
      <circle cx="50" cy="50" r="49" fill={`url(#halo-${uid})`} />
      {/* Subtle orbital reticle ring */}
      <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(125, 211, 252, 0.16)" strokeWidth="0.7" strokeDasharray="2 3" />

      {/* Unlit lunar hemisphere (earthshine) */}
      <circle cx="50" cy="50" r="36" fill={`url(#earthshine-${uid})`} />

      {/* Illuminated hemisphere + maria/craters clipped cleanly */}
      <g clipPath={`url(#moonclip-${uid})`}>
        {litPath && <path d={litPath} fill={`url(#lit-${uid})`} />}
        <ellipse cx="41" cy="39" rx="7" ry="5" fill="rgba(30, 41, 59, 0.13)" />
        <ellipse cx="58" cy="48" rx="9" ry="7" fill="rgba(30, 41, 59, 0.11)" />
        <circle cx="46" cy="60" r="5" fill="rgba(30, 41, 59, 0.1)" />
        <circle cx="64" cy="33" r="3.5" fill="rgba(30, 41, 59, 0.12)" />
        <circle cx="35" cy="53" r="3" fill="rgba(255, 255, 255, 0.14)" />
        <circle cx="53" cy="68" r="2.4" fill="rgba(255, 255, 255, 0.18)" />
      </g>

      <circle cx="50" cy="50" r="36" fill="none" stroke="rgba(186, 230, 253, 0.42)" strokeWidth="1" />
    </svg>
  );
}
