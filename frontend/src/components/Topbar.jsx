import React, { useEffect, useState } from 'react';
import { Bell, Clock, LogOut, MapPin, Menu, Settings as SettingsIcon, Wifi } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { NAV_ITEMS } from './Sidebar';

export default function Topbar({ onOpenMobileMenu }) {
  const {
    activePage,
    setActivePage,
    settings,
    espStatus,
    wsStatus,
    notifications,
    clearNotifications,
    authUser,
    handleSignOut,
  } = useApp();

  const [nowStr, setNowStr] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    const updateClock = () => {
      const d = new Date();
      const tz = settings?.timezone || undefined;
      const hour12 = settings?.time_format === '12h';
      try {
        setNowStr(
          d.toLocaleString([], {
            timeZone: tz,
            month: 'short',
            day: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12,
          })
        );
      } catch {
        setNowStr(d.toLocaleString());
      }
    };
    updateClock();
    const t = setInterval(updateClock, 1000);
    return () => clearInterval(t);
  }, [settings]);

  const currentItem = NAV_ITEMS.find((n) => n.id === activePage);
  const currentTitle = currentItem?.label || 'Overview';

  const espBadge = (() => {
    if (espStatus === 'connected') return { cls: 'badge-success', dot: 'dot-success', text: 'ESP32 Online' };
    if (espStatus === 'disconnected') return { cls: 'badge-warning', dot: 'dot-warning', text: 'ESP32 Offline' };
    if (espStatus === 'error') return { cls: 'badge-error', dot: 'dot-error', text: 'Sensor Error' };
    return { cls: 'badge-muted', dot: 'dot-muted', text: 'Awaiting Sensor' };
  })();

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          className="btn btn-icon mobile-menu-btn"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu size={17} />
        </button>
        <div>
          <div className="font-display" style={{ fontSize: 16.5, fontWeight: 600, letterSpacing: '-0.015em', color: 'var(--starlight)' }}>
            {currentTitle}
          </div>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 600 }}>
            STELLARIS · {currentItem?.group || 'Observatory'}
          </div>
        </div>
      </div>

      <div className="topbar-right">
        <div className="topbar-pill" title="Configured observer location">
          <MapPin size={13} color="#38bdf8" />
          <span>{settings?.location_name || 'Loading site...'}</span>
        </div>

        <div className="topbar-pill mono" title={`Timezone: ${settings?.timezone || 'Local'}`}>
          <Clock size={13} color="#a78bfa" />
          <span>{nowStr}</span>
        </div>

        <span className={`badge ${espBadge.cls}`} title={`WebSocket stream: ${wsStatus}`}>
          <span className={`dot ${espBadge.dot}`} />
          {espBadge.text}
        </span>

        <span className="topbar-pill" title={`Live WebSocket: ${wsStatus}`} style={{ padding: '4px 9px' }}>
          <Wifi size={13} color={wsStatus === 'connected' ? '#4ade80' : '#7c90b2'} />
        </span>

        <div style={{ position: 'relative' }}>
          <button
            className="btn btn-icon"
            onClick={() => setNotifOpen((v) => !v)}
            title="Observatory Notifications"
            aria-label="Notifications"
          >
            <Bell size={15} />
            {notifications.length > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: 5,
                  right: 5,
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: '#38bdf8',
                  boxShadow: '0 0 8px #38bdf8',
                }}
              />
            )}
          </button>
          {notifOpen && (
            <div
              className="card"
              style={{
                position: 'absolute',
                right: 0,
                top: 42,
                width: 320,
                zIndex: 60,
                padding: 14,
                background: 'rgba(8, 14, 34, 0.96)',
                borderColor: 'rgba(56, 189, 248, 0.35)',
                boxShadow: 'var(--shadow-elevated)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong className="font-display" style={{ fontSize: 13 }}>Observatory Event Log</strong>
                {notifications.length > 0 && (
                  <button
                    className="btn"
                    style={{ padding: '3px 9px', fontSize: 11 }}
                    onClick={clearNotifications}
                  >
                    Clear
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '12px 0' }}>
                  No recent telemetry events.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 240, overflowY: 'auto' }}>
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      style={{
                        fontSize: 12,
                        padding: '7px 9px',
                        borderRadius: 7,
                        background: 'rgba(56, 189, 248, 0.06)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div>{n.message}</div>
                      <div className="mono" style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{n.time}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <button
          className="btn btn-icon"
          onClick={() => setActivePage('settings')}
          title="Site & System Settings"
          aria-label="Settings"
        >
          <SettingsIcon size={15} />
        </button>

        <button
          className="btn btn-icon"
          onClick={handleSignOut}
          title={authUser?.email ? `Sign out (${authUser.email})` : 'Sign out'}
          aria-label="Sign out"
        >
          <LogOut size={15} />
        </button>
      </div>
    </header>
  );
}
