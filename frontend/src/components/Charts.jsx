import React, { useId, useState } from 'react';

/**
 * Astronomical SVG line/area chart with luminous cyan & violet gradients,
 * fine coordinate gridlines, glowing hover node, and tabular readout.
 */
export function InteractiveLineChart({
  data = [],
  xKey = 'label',
  series = [{ key: 'value', label: 'Value', color: '#38bdf8' }],
  height = 230,
  simple = false,
  unit = '',
  zeroLine = false,
  formatX,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const uid = useId().replace(/:/g, '');

  if (!data || data.length === 0) {
    return (
      <div
        style={{
          height,
          display: 'grid',
          placeItems: 'center',
          color: 'var(--text-muted)',
          fontSize: 12.5,
          border: '1px dashed var(--border-subtle)',
          borderRadius: 10,
          background: 'rgba(6, 12, 28, 0.5)',
        }}
      >
        No telemetry data available to plot
      </div>
    );
  }

  const width = 700;
  const pad = { top: 18, right: 20, bottom: 32, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allVals = [];
  for (const row of data) {
    for (const s of series) {
      const v = row[s.key];
      if (typeof v === 'number' && !Number.isNaN(v)) allVals.push(v);
    }
  }
  if (zeroLine) allVals.push(0);

  let minY = allVals.length ? Math.min(...allVals) : 0;
  let maxY = allVals.length ? Math.max(...allVals) : 10;
  if (minY === maxY) {
    minY -= 1;
    maxY += 1;
  }
  const spanY = maxY - minY;
  minY -= spanY * 0.09;
  maxY += spanY * 0.09;

  const xPos = (i) => (data.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (data.length - 1)) * plotW);
  const yPos = (v) => pad.top + ((maxY - v) / (maxY - minY)) * plotH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => maxY - t * (maxY - minY));
  const xTickIndices =
    data.length <= 5
      ? data.map((_, i) => i)
      : [0, Math.floor((data.length - 1) * 0.25), Math.floor((data.length - 1) * 0.5), Math.floor((data.length - 1) * 0.75), data.length - 1];

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(pad.left, Math.min(width - pad.right, relX));
    const idx = data.length === 1 ? 0 : Math.round(((clamped - pad.left) / plotW) * (data.length - 1));
    setHoverIdx(idx);
  };

  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8,
          flexWrap: 'wrap',
          gap: 8,
          minHeight: 24,
        }}
      >
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          {series.map((s) => (
            <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>
              <span
                style={{
                  width: 12,
                  height: 3,
                  background: s.color,
                  display: 'inline-block',
                  borderRadius: 2,
                  boxShadow: `0 0 8px ${s.color}`,
                }}
              />
              <span>{s.label}</span>
            </div>
          ))}
        </div>

        {hovered && (
          <div
            className="mono"
            style={{
              fontSize: 11.5,
              color: '#e0f2fe',
              background: 'rgba(11, 22, 50, 0.92)',
              border: '1px solid rgba(56, 189, 248, 0.38)',
              padding: '2px 10px',
              borderRadius: 6,
            }}
          >
            {(formatX ? formatX(hovered[xKey]) : hovered[xKey]) || ''} —{' '}
            {series
              .map((s) => {
                const v = hovered[s.key];
                return v !== null && v !== undefined ? `${s.label}: ${Number(v).toFixed(2)}${unit}` : null;
              })
              .filter(Boolean)
              .join(' · ')}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`area-${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.24" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0.0" />
            </linearGradient>
          ))}
          <filter id={`glow-${uid}`}>
            <feGaussianBlur stdDeviation="2.1" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {yTicks.map((val, idx) => {
          const y = yPos(val);
          return (
            <g key={idx}>
              <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="rgba(136, 174, 245, 0.12)" strokeDasharray="3 4" />
              <text x={pad.left - 9} y={y + 3.5} textAnchor="end" fill="#7c90b2" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {Math.abs(val) >= 100 ? val.toFixed(0) : val.toFixed(1)}
              </text>
            </g>
          );
        })}

        {zeroLine && minY < 0 && maxY > 0 && (
          <g>
            <line
              x1={pad.left}
              y1={yPos(0)}
              x2={width - pad.right}
              y2={yPos(0)}
              stroke="rgba(251, 191, 36, 0.45)"
              strokeDasharray="5 4"
              strokeWidth="1.2"
            />
            <text x={width - pad.right - 4} y={yPos(0) - 4} textAnchor="end" fill="#fbbf24" fontSize="9.5" fontWeight="600">
              Horizon 0°
            </text>
          </g>
        )}

        {xTickIndices.map((idx) => {
          const x = xPos(idx);
          const rawLabel = data[idx]?.[xKey];
          const text = formatX ? formatX(rawLabel) : String(rawLabel ?? '').slice(0, 14);
          return (
            <text
              key={idx}
              x={x}
              y={height - 8}
              textAnchor="middle"
              fill="#7c90b2"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {text}
            </text>
          );
        })}

        {series.map((s) => {
          const pts = data
            .map((row, idx) => ({ idx, v: row[s.key] }))
            .filter((p) => typeof p.v === 'number' && !Number.isNaN(p.v));
          if (!pts.length) return null;

          const pathD = pts
            .map((p, k) => `${k === 0 ? 'M' : 'L'} ${xPos(p.idx).toFixed(1)} ${yPos(p.v).toFixed(1)}`)
            .join(' ');

          const firstX = xPos(pts[0].idx).toFixed(1);
          const lastX = xPos(pts[pts.length - 1].idx).toFixed(1);
          const baseY = yPos(minY).toFixed(1);
          const areaD = `${pathD} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;

          return (
            <g key={s.key}>
              {!simple && <path d={areaD} fill={`url(#area-${uid}-${s.key})`} />}
              <path
                d={pathD}
                fill="none"
                stroke={s.color}
                strokeWidth="2.1"
                strokeLinejoin="round"
                strokeLinecap="round"
                filter={simple ? undefined : `url(#glow-${uid})`}
              />
              {pts.length <= 28 &&
                pts.map((p) => (
                  <circle key={p.idx} cx={xPos(p.idx)} cy={yPos(p.v)} r="2.4" fill={s.color} />
                ))}
            </g>
          );
        })}

        {hoverIdx !== null && (
          <g>
            <line
              x1={xPos(hoverIdx)}
              y1={pad.top}
              x2={xPos(hoverIdx)}
              y2={height - pad.bottom}
              stroke="rgba(56, 189, 248, 0.45)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            {series.map((s) => {
              const v = data[hoverIdx]?.[s.key];
              if (typeof v !== 'number' || Number.isNaN(v)) return null;
              return (
                <g key={s.key}>
                  <circle cx={xPos(hoverIdx)} cy={yPos(v)} r="5.5" fill={s.color} fillOpacity="0.24" />
                  <circle cx={xPos(hoverIdx)} cy={yPos(v)} r="3.4" fill="#ffffff" stroke={s.color} strokeWidth="2" />
                </g>
              );
            })}
          </g>
        )}
      </svg>
    </div>
  );
}
