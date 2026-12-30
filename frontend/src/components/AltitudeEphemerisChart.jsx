import React, { useId, useMemo, useState } from 'react';

/**
 * Monotone cubic Hermite spline (Fritsch–Carlson) so astronomical trajectories
 * render as silk-smooth curves without artificial overshoot between hourly points.
 */
function buildSmoothPath(points) {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  if (n === 2) {
    return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)} L ${points[1].x.toFixed(2)} ${points[1].y.toFixed(2)}`;
  }

  const dx = new Array(n - 1);
  const dy = new Array(n - 1);
  const m = new Array(n - 1);
  for (let i = 0; i < n - 1; i += 1) {
    dx[i] = points[i + 1].x - points[i].x;
    dy[i] = points[i + 1].y - points[i].y;
    m[i] = dx[i] !== 0 ? dy[i] / dx[i] : 0;
  }

  const tangents = new Array(n);
  tangents[0] = m[0];
  tangents[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i += 1) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (m[i - 1] + m[i]) / 2;
    }
  }

  // Clamp tangents to preserve monotonicity
  for (let i = 0; i < n - 1; i += 1) {
    if (m[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / m[i];
      const b = tangents[i + 1] / m[i];
      const mag = a * a + b * b;
      if (mag > 9) {
        const t = 3 / Math.sqrt(mag);
        tangents[i] = t * a * m[i];
        tangents[i + 1] = t * b * m[i];
      }
    }
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const seg = dx[i] / 3;
    const c1x = points[i].x + seg;
    const c1y = points[i].y + tangents[i] * seg;
    const c2x = points[i + 1].x - seg;
    const c2y = points[i + 1].y - tangents[i + 1] * seg;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${points[i + 1].x.toFixed(2)} ${points[i + 1].y.toFixed(2)}`;
  }
  return d;
}

function formatDeg(val, decimals = 1) {
  if (typeof val !== 'number' || Number.isNaN(val)) return '—';
  const sign = val < 0 ? '−' : val > 0 ? '+' : '';
  return `${sign}${Math.abs(val).toFixed(decimals)}°`;
}

function computeNiceYTicks(minRaw, maxRaw) {
  const stepCandidates = [15, 20, 30];
  const low = Math.min(minRaw, -10);
  const high = Math.max(maxRaw, 10);
  const roughSpan = high - low;
  const step = roughSpan > 125 ? stepCandidates[2] : roughSpan > 78 ? stepCandidates[1] : stepCandidates[0];

  const minTick = Math.max(-90, Math.floor(low / step) * step);
  const maxTick = Math.min(90, Math.ceil(high / step) * step);
  const ticks = [];
  for (let v = minTick; v <= maxTick; v += step) {
    ticks.push(v);
  }
  if (!ticks.includes(0)) {
    ticks.push(0);
    ticks.sort((a, b) => a - b);
  }
  return { ticks, minY: minTick, maxY: maxTick };
}

/**
 * Observatory-grade 24-hour topocentric altitude ephemeris chart.
 * Preserves every Skyfield calculated data point, timestamp, and trajectory.
 */
export default function AltitudeEphemerisChart({
  data = [],
  targetName = 'Jupiter',
  timezone = '',
  isAstronomicalNight = false,
}) {
  const uid = useId().replace(/:/g, '');
  const [hoverIdx, setHoverIdx] = useState(null);
  const [activeLegend, setActiveLegend] = useState(null);

  const series = useMemo(
    () => [
      {
        key: 'target_altitude_deg',
        label: targetName,
        color: '#22d3ee',
        colorEnd: '#67e8f9',
        glow: 'rgba(34, 211, 238, 0.55)',
        strokeWidth: 2.05,
        dash: undefined,
      },
      {
        key: 'moon_altitude_deg',
        label: 'Moon',
        color: '#c4b5fd',
        colorEnd: '#a78bfa',
        glow: 'rgba(196, 181, 253, 0.45)',
        strokeWidth: 1.7,
        dash: undefined,
      },
      {
        key: 'sun_altitude_deg',
        label: 'Sun',
        color: '#d9a452',
        colorEnd: '#f0ca84',
        glow: 'rgba(217, 164, 82, 0.42)',
        strokeWidth: 1.75,
        dash: undefined,
      },
    ],
    [targetName]
  );

  const stats = useMemo(() => {
    if (!data || !data.length) return [];
    return series.map((s) => {
      let min = Infinity;
      let max = -Infinity;
      let peakLabel = '';
      for (const row of data) {
        const v = row[s.key];
        if (typeof v !== 'number' || Number.isNaN(v)) continue;
        if (v < min) min = v;
        if (v > max) {
          max = v;
          peakLabel = row.hour_label || '';
        }
      }
      return {
        ...s,
        min: Number.isFinite(min) ? min : null,
        max: Number.isFinite(max) ? max : null,
        peakLabel,
      };
    });
  }, [data, series]);

  if (!data || data.length === 0) {
    return (
      <div className="ephem-card ephem-empty">
        No ephemeris timeline available to plot
      </div>
    );
  }

  const width = 960;
  const height = 356;
  const pad = { top: 26, right: 28, bottom: 44, left: 58 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  let minRaw = 0;
  let maxRaw = 0;
  for (const row of data) {
    for (const s of series) {
      const v = row[s.key];
      if (typeof v === 'number' && !Number.isNaN(v)) {
        if (v < minRaw) minRaw = v;
        if (v > maxRaw) maxRaw = v;
      }
    }
  }

  const { ticks: yTicks, minY, maxY } = computeNiceYTicks(minRaw - 4, maxRaw + 4);
  const spanY = Math.max(1, maxY - minY);

  const xPos = (i) => (data.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (data.length - 1)) * plotW);
  const yPos = (v) => pad.top + ((maxY - v) / spanY) * plotH;
  const horizonY = yPos(0);

  // Clean 4-hour labeled ticks across 00:00 -> 00:00 (preserves exact timestamps from data)
  const majorIndices = [];
  if (data.length === 25) {
    for (let i = 0; i <= 24; i += 4) majorIndices.push(i);
  } else {
    const step = Math.max(1, Math.round((data.length - 1) / 6));
    for (let i = 0; i < data.length; i += step) majorIndices.push(i);
    if (majorIndices[majorIndices.length - 1] !== data.length - 1) {
      majorIndices.push(data.length - 1);
    }
  }

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * width;
    const clamped = Math.max(pad.left, Math.min(width - pad.right, relX));
    const idx = data.length === 1 ? 0 : Math.round(((clamped - pad.left) / plotW) * (data.length - 1));
    setHoverIdx(idx);
  };

  const hovered = hoverIdx !== null ? data[hoverIdx] : null;
  const hoverPctX = hoverIdx !== null ? (xPos(hoverIdx) / width) * 100 : 0;
  const tooltipOnLeft = hoverPctX > 66;

  return (
    <section className="ephem-card" aria-label={`24-Hour Altitude Ephemeris for ${targetName}, Moon, and Sun`}>
      <header className="ephem-header">
        <div className="ephem-heading">
          <div className="ephem-eyebrow">EPHEMERIS · 24-HOUR ALTITUDE</div>
          <h3 className="ephem-title">
            24-Hour Altitude Ephemeris — <span>{targetName}</span>, Moon &amp; Sun
          </h3>
          <p className="ephem-subtitle">
            Calculated topocentric altitude ({timezone || 'local time'}) · 00:00 to 00:00
          </p>
        </div>

        <div className="ephem-header-right">
          <span className={`ephem-status ${isAstronomicalNight ? 'is-night' : 'is-twilight'}`}>
            <span className="ephem-status-dot" aria-hidden="true" />
            {isAstronomicalNight ? 'Astronomical Night' : 'Twilight / Daylight'}
          </span>

          <div className="ephem-legend" role="list" aria-label="Celestial bodies legend">
            {series.map((s) => {
              const isDim = activeLegend && activeLegend !== s.key;
              const isFocus = activeLegend === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  className={`ephem-legend-item ${isDim ? 'is-dim' : ''} ${isFocus ? 'is-focus' : ''}`}
                  onMouseEnter={() => setActiveLegend(s.key)}
                  onMouseLeave={() => setActiveLegend(null)}
                  onFocus={() => setActiveLegend(s.key)}
                  onBlur={() => setActiveLegend(null)}
                >
                  <span
                    className="ephem-legend-swatch"
                    style={{ background: s.color, boxShadow: `0 0 8px ${s.glow}` }}
                    aria-hidden="true"
                  />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <div className="ephem-plot-wrap" onMouseLeave={() => setHoverIdx(null)}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="ephem-svg"
          role="img"
          aria-label={`Altitude curves from 00:00 to 00:00 for ${targetName}, Moon, and Sun`}
          onMouseMove={handleMouseMove}
        >
          <defs>
            {series.map((s) => (
              <linearGradient key={`line-${s.key}`} id={`ephem-line-${uid}-${s.key}`} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor={s.color} />
                <stop offset="50%" stopColor={s.colorEnd} />
                <stop offset="100%" stopColor={s.color} />
              </linearGradient>
            ))}

            {/* Ultra-subtle glow strictly around curves */}
            <filter id={`ephem-glow-${uid}`} x="-10%" y="-25%" width="120%" height="150%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            {/* Extremely subtle positive-altitude wash for target body only */}
            <linearGradient id={`ephem-target-wash-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.065" />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
            </linearGradient>

            <clipPath id={`ephem-above-horizon-${uid}`}>
              <rect x={pad.left} y={pad.top} width={plotW} height={Math.max(0, horizonY - pad.top)} />
            </clipPath>

            <linearGradient id={`ephem-below-shade-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(12, 19, 36, 0.28)" />
              <stop offset="100%" stopColor="rgba(3, 6, 14, 0.45)" />
            </linearGradient>
          </defs>

          {/* Whisper-subtle below-horizon depth zone */}
          {horizonY < pad.top + plotH && (
            <rect
              x={pad.left}
              y={Math.max(pad.top, horizonY)}
              width={plotW}
              height={Math.max(0, pad.top + plotH - Math.max(pad.top, horizonY))}
              fill={`url(#ephem-below-shade-${uid})`}
            />
          )}

          {/* Faint vertical hour gridlines */}
          {majorIndices.map((idx) => {
            const x = xPos(idx);
            return (
              <line
                key={`vg-${idx}`}
                x1={x}
                y1={pad.top}
                x2={x}
                y2={pad.top + plotH}
                stroke="rgba(148, 178, 224, 0.045)"
                strokeWidth="1"
              />
            );
          })}

          {/* Thin, low-opacity horizontal degree gridlines + Y-axis labels */}
          {yTicks.map((val) => {
            const y = yPos(val);
            const isZero = val === 0;
            return (
              <g key={`yg-${val}`}>
                {!isZero && (
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={pad.left + plotW}
                    y2={y}
                    stroke="rgba(148, 178, 224, 0.075)"
                    strokeWidth="1"
                  />
                )}
                <text
                  x={pad.left - 14}
                  y={y + 3.5}
                  textAnchor="end"
                  fill={isZero ? 'rgba(226, 232, 240, 0.72)' : 'rgba(148, 163, 184, 0.62)'}
                  fontSize="10.5"
                  fontFamily="IBM Plex Mono, JetBrains Mono, monospace"
                >
                  {val === 0 ? '0°' : formatDeg(val, 0)}
                </text>
              </g>
            );
          })}

          {/* Subtle dashed Horizon 0° reference line */}
          {minY <= 0 && maxY >= 0 && (
            <g>
              <line
                x1={pad.left}
                y1={horizonY}
                x2={pad.left + plotW}
                y2={horizonY}
                stroke="rgba(226, 232, 240, 0.34)"
                strokeWidth="1"
                strokeDasharray="4 6"
              />
              <rect
                x={pad.left + plotW - 80}
                y={horizonY - 19}
                width="76"
                height="15"
                rx="3"
                fill="rgba(7, 12, 24, 0.85)"
                stroke="rgba(226, 232, 240, 0.16)"
                strokeWidth="0.7"
              />
              <text
                x={pad.left + plotW - 42}
                y={horizonY - 8.5}
                textAnchor="middle"
                fill="rgba(226, 232, 240, 0.68)"
                fontSize="8.2"
                letterSpacing="0.09em"
                fontFamily="IBM Plex Mono, JetBrains Mono, monospace"
              >
                HORIZON 0°
              </text>
            </g>
          )}

          {/* Crisp 24-hour X-axis baseline & labels (00:00 -> 00:00) */}
          <line
            x1={pad.left}
            y1={pad.top + plotH}
            x2={pad.left + plotW}
            y2={pad.top + plotH}
            stroke="rgba(148, 178, 224, 0.14)"
            strokeWidth="1"
          />
          {majorIndices.map((idx) => {
            const x = xPos(idx);
            const isFirst = idx === 0;
            const isLast = idx === data.length - 1;
            const label = data[idx]?.hour_label ?? '';
            return (
              <g key={`xt-${idx}`}>
                <line
                  x1={x}
                  y1={pad.top + plotH}
                  x2={x}
                  y2={pad.top + plotH + 5}
                  stroke="rgba(148, 178, 224, 0.24)"
                  strokeWidth="1"
                />
                <text
                  x={x}
                  y={height - 14}
                  textAnchor={isFirst ? 'start' : isLast ? 'end' : 'middle'}
                  fill="rgba(148, 163, 184, 0.68)"
                  fontSize="10.5"
                  fontFamily="IBM Plex Mono, JetBrains Mono, monospace"
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* Smooth celestial altitude curves (no heavy overlapping area fills) */}
          {[...series].reverse().map((s) => {
            const pts = data
              .map((row, idx) => {
                const v = row[s.key];
                if (typeof v !== 'number' || Number.isNaN(v)) return null;
                return { idx, v, x: xPos(idx), y: yPos(v) };
              })
              .filter(Boolean);
            if (!pts.length) return null;

            const pathD = buildSmoothPath(pts);
            const isTarget = s.key === 'target_altitude_deg';
            const isDim = activeLegend && activeLegend !== s.key;
            const isFocus = activeLegend === s.key;

            const washD = isTarget
              ? `${pathD} L ${pts[pts.length - 1].x.toFixed(2)} ${horizonY.toFixed(2)} L ${pts[0].x.toFixed(2)} ${horizonY.toFixed(2)} Z`
              : null;

            return (
              <g
                key={`s-${s.key}`}
                style={{
                  opacity: isDim ? 0.2 : 1,
                  transition: 'opacity 180ms ease',
                }}
              >
                {washD && (
                  <path
                    d={washD}
                    fill={`url(#ephem-target-wash-${uid})`}
                    clipPath={`url(#ephem-above-horizon-${uid})`}
                  />
                )}

                {/* Soft curve-only glow pass */}
                <path
                  d={pathD}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={isFocus ? s.strokeWidth + 2.2 : s.strokeWidth + 1.4}
                  strokeOpacity={isFocus ? 0.34 : 0.16}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter={`url(#ephem-glow-${uid})`}
                />

                {/* Razor-clean primary trajectory */}
                <path
                  d={pathD}
                  fill="none"
                  stroke={`url(#ephem-line-${uid}-${s.key})`}
                  strokeWidth={isFocus ? s.strokeWidth + 0.55 : s.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Small, refined hourly data-point indicators */}
                {pts.map((p) => {
                  const showMajor = p.idx % 2 === 0 || isFocus;
                  if (!showMajor) return null;
                  const isHovered = hoverIdx === p.idx;
                  return (
                    <circle
                      key={`pt-${s.key}-${p.idx}`}
                      cx={p.x}
                      cy={p.y}
                      r={isHovered ? 3.1 : 1.9}
                      fill="#050914"
                      stroke={s.color}
                      strokeWidth={isHovered ? 1.8 : 1.15}
                      strokeOpacity={isHovered ? 1 : 0.82}
                    />
                  );
                })}
              </g>
            );
          })}

          {/* Hover vertical guide & luminous intersection rings */}
          {hoverIdx !== null && (
            <g>
              <line
                x1={xPos(hoverIdx)}
                y1={pad.top}
                x2={xPos(hoverIdx)}
                y2={pad.top + plotH}
                stroke="rgba(226, 232, 240, 0.24)"
                strokeWidth="1"
                strokeDasharray="2 4"
              />
              {series.map((s) => {
                const v = data[hoverIdx]?.[s.key];
                if (typeof v !== 'number' || Number.isNaN(v)) return null;
                const dim = activeLegend && activeLegend !== s.key;
                return (
                  <g key={`hv-${s.key}`} style={{ opacity: dim ? 0.25 : 1 }}>
                    <circle cx={xPos(hoverIdx)} cy={yPos(v)} r="7.5" fill={s.color} fillOpacity="0.16" />
                    <circle
                      cx={xPos(hoverIdx)}
                      cy={yPos(v)}
                      r="3.8"
                      fill="#f8fafc"
                      stroke={s.color}
                      strokeWidth="1.9"
                    />
                  </g>
                );
              })}
            </g>
          )}
        </svg>

        {/* Refined floating hover tooltip */}
        {hovered && (
          <div
            className="ephem-tooltip"
            style={{
              left: tooltipOnLeft ? 'auto' : `calc(${hoverPctX}% + 16px)`,
              right: tooltipOnLeft ? `calc(${100 - hoverPctX}% + 16px)` : 'auto',
            }}
            role="status"
            aria-live="polite"
          >
            <div className="ephem-tooltip-time">
              <span>{hovered.hour_label}</span>
              {timezone && <span className="ephem-tooltip-tz">{timezone.split('/').pop()?.replace(/_/g, ' ')}</span>}
            </div>
            <div className="ephem-tooltip-rows">
              {series.map((s) => {
                const v = hovered[s.key];
                const above = typeof v === 'number' && v >= 0;
                return (
                  <div key={`tt-${s.key}`} className="ephem-tooltip-row">
                    <span className="ephem-tooltip-label">
                      <span className="ephem-tooltip-dot" style={{ background: s.color, boxShadow: `0 0 6px ${s.glow}` }} />
                      {s.label}
                    </span>
                    <span className="ephem-tooltip-val">
                      {formatDeg(v, 2)}
                      <small className={above ? 'is-up' : 'is-down'}>{above ? 'Above' : 'Below'}</small>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Understated peak/range footer directly from calculated timeline */}
      <footer className="ephem-footer">
        {stats.map((st) => (
          <div key={`st-${st.key}`} className="ephem-stat">
            <span className="ephem-stat-dot" style={{ background: st.color }} aria-hidden="true" />
            <span className="ephem-stat-name">{st.label}</span>
            <span className="ephem-stat-val mono">
              {formatDeg(st.min, 1)} to {formatDeg(st.max, 1)}
            </span>
            {st.peakLabel && (
              <span className="ephem-stat-peak mono">peak {st.peakLabel}</span>
            )}
          </div>
        ))}
      </footer>
    </section>
  );
}
