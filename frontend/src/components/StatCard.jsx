import React, { useEffect, useRef, useState } from 'react';

const ACCENTS = {
  cyan: {
    color: '#38bdf8',
    border: 'rgba(56, 189, 248, 0.3)',
    glow: 'radial-gradient(circle at 88% 14%, rgba(56, 189, 248, 0.14), transparent 58%)',
  },
  violet: {
    color: '#a78bfa',
    border: 'rgba(139, 92, 246, 0.3)',
    glow: 'radial-gradient(circle at 88% 14%, rgba(139, 92, 246, 0.15), transparent 58%)',
  },
  blue: {
    color: '#60a5fa',
    border: 'rgba(96, 165, 250, 0.3)',
    glow: 'radial-gradient(circle at 88% 14%, rgba(59, 130, 246, 0.15), transparent 58%)',
  },
  emerald: {
    color: '#34d399',
    border: 'rgba(52, 211, 153, 0.26)',
    glow: 'radial-gradient(circle at 88% 14%, rgba(52, 211, 153, 0.12), transparent 58%)',
  },
  amber: {
    color: '#fbbf24',
    border: 'rgba(251, 191, 36, 0.26)',
    glow: 'radial-gradient(circle at 88% 14%, rgba(251, 191, 36, 0.12), transparent 58%)',
  },
  slate: {
    color: '#94a3b8',
    border: 'var(--border-subtle)',
    glow: 'radial-gradient(circle at 88% 14%, rgba(148, 163, 184, 0.08), transparent 58%)',
  },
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

  const theme = ACCENTS[accent] || ACCENTS.cyan;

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
        borderColor: theme.border,
        backgroundImage: `${theme.glow}, linear-gradient(155deg, rgba(16, 26, 58, 0.76) 0%, rgba(9, 15, 36, 0.84) 100%)`,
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
                background: `${theme.color}1a`,
                border: `1px solid ${theme.color}40`,
              }}
            >
              <Icon size={14} color={theme.color} />
            </span>
          )}
          <span>{title}</span>
        </div>
        {badge && <span className={`badge badge-${badgeTone}`}>{badge}</span>}
      </div>

      <div>
        <div
          className={`font-display ${flash ? 'value-flash' : ''}`}
          style={{
            fontSize: 26,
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
                color: theme.color,
                marginLeft: 6,
                fontFamily: 'Plus Jakarta Sans, sans-serif',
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
            borderTop: '1px solid rgba(136, 174, 245, 0.13)',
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
