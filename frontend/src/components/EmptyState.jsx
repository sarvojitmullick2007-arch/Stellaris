import React from 'react';
import { Database } from 'lucide-react';

export default function EmptyState({ icon: Icon = Database, title, description, action }) {
  return (
    <div
      style={{
        padding: '32px 20px',
        textAlign: 'center',
        borderRadius: 11,
        border: '1px dashed var(--border-subtle)',
        background: 'var(--bg-secondary)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: 11,
          display: 'grid',
          placeItems: 'center',
          background: 'var(--border-subtle)',
          border: '1px solid var(--border-subtle)',
          color: 'var(--data)',
        }}
      >
        <Icon size={20} />
      </div>
      <div className="font-display" style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--starlight)' }}>{title}</div>
      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', maxWidth: 460 }}>{description}</div>
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
}
