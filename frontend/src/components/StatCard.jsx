import React, { useEffect, useRef, useState } from 'react';

const ACCENTS = {
  emerald: 'var(--status-success)',
  amber: 'var(--status-warning)',
  slate: 'var(--text-secondary)',
};

export default function StatCard({
  title,
  value,
  unit,
  subtitle,
  badge,
  badgeTone = 'muted',
  accent = 'cyan',
  icon: Icon,
  footer,
  onClick,
}) {
  const prevValRef = useRef(value);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    if (prevValRef.current !== value && prevValRef.current !== undefined) {
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 900);
      prevValRef.current = value;
      return () => clearTimeout(t);
    }
    prevValRef.current = value;
    return undefined;
  }, [value]);

  const color = ACCENTS[accent] || 'var(--data)';

  return (
    <div
      className="card"
      onClick={onClick}
      style={{
        cursor: onClick ? 'pointer' : 'default',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            color: 'var(--text-secondary)',
            fontSize: 12.5,
            fontWeight: 600,
          }}
        >
          {Icon && (
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                display: 'grid',
                placeItems: 'center',
                background: 'var(--bg-subtle)',
              }}
            >
              <Icon size={14} color={color} />
            </span>
          )}
          <span>{title}</span>
        </div>
        {badge && <span className={`badge badge-${badgeTone}`}>{badge}</span>}
      </div>

      <div>
        <div
          className={`mono ${flash ? 'value-flash' : ''}`}
          style={{
            fontSize: 21,
            fontWeight: 600,
            letterSpacing: '-0.025em',
            color: 'var(--starlight)',
            lineHeight: 1.15,
          }}
        >
          {value}
          {unit && (
            <span
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: color,
                marginLeft: 6,

              }}
            >
              {unit}
            </span>
          )}
        </div>
        {subtitle && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 5 }}>{subtitle}</div>
        )}
      </div>

      {footer && (
        <div
          style={{
            borderTop: '1px solid var(--border-subtle)',
            paddingTop: 9,
            fontSize: 11.5,
            color: 'var(--text-muted)',
          }}
        >
          {footer}
        </div>
      )}
    </div>
  );
}
