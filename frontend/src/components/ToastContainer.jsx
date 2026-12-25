import React from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function ToastContainer() {
  const { toasts, dismissToast } = useApp();
  if (!toasts.length) return null;

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 20,
        right: 20,
        zIndex: 90,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        maxWidth: 370,
      }}
    >
      {toasts.map((t) => {
        const Icon = t.type === 'success' ? CheckCircle2 : t.type === 'error' ? XCircle : Info;
        const color = t.type === 'success' ? '#4ade80' : t.type === 'error' ? '#f87171' : '#38bdf8';
        return (
          <div
            key={t.id}
            className="card"
            style={{
              padding: '11px 14px',
              background: 'rgba(9, 16, 38, 0.96)',
              borderColor: `${color}55`,
              boxShadow: 'var(--shadow-elevated)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 12.5, color: 'var(--text-primary)' }}>
              <Icon size={16} color={color} style={{ flexShrink: 0 }} />
              <span>{t.message}</span>
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
