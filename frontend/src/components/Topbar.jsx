import React, { useEffect, useRef, useState } from 'react';
import { Bell, ChevronDown, LogOut, MapPin, Menu, PanelLeftClose, PanelLeftOpen, Search, Settings } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { NAV_ITEMS, StationStatus } from './Sidebar';
import DetectSite from './DetectSite';

function SiteClock({ settings }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  const zone = settings?.timezone || undefined;
  const options = {
    timeZone: zone, hourCycle: settings?.time_format === '12h' ? 'h12' : 'h23',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  };
  let formatted;
  try {
    formatted = now.toLocaleTimeString([], options);
  } catch {
    options.timeZone = undefined;
    formatted = now.toLocaleTimeString([], options);
  }
  return (
    <time className="mono" title={options.timeZone || 'Local time'}>
      {formatted}
      <small>{now.toLocaleDateString([], {
        timeZone: options.timeZone, day: '2-digit', month: 'short', year: 'numeric',
      })}</small>
    </time>
  );
}

function Notifications() {
  const { notifications, clearNotifications } = useApp();
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  useEffect(() => {
    if (!open) return;
    const outside = e => { if (!root.current.contains(e.target)) setOpen(false); };
    const escape = e => {
      if (e.key === 'Escape') {
        setOpen(false);
        root.current.querySelector('button').focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return (
    <div ref={root}>
      <button className="btn btn-icon" aria-label="Notifications" aria-expanded={open}
        onClick={() => setOpen(!open)}>
        <Bell />{notifications.length > 0 && <i />}
      </button>
      {open && (
        <section className="card events">
          <div className="card-header">
            <strong className="card-title">Observatory event log</strong>
            {notifications.length > 0 && <button className="btn" onClick={clearNotifications}>Clear</button>}
          </div>
          {!notifications.length && 'No recent telemetry events.'}
          {notifications.map(n => <p key={n.id}>{n.message}<small className="mono">{n.time}</small></p>)}
        </section>
      )}
    </div>
  );
}

export default function Topbar({ mobile, collapsed, onToggle, onSearch }) {
  const { activePage, setActivePage, settings, authUser, handleSignOut } = useApp();
  const Toggle = mobile ? Menu : collapsed ? PanelLeftOpen : PanelLeftClose;
  const location = settings?.location_name || 'Set location';
  return (
    <header className="topbar">
      <button className="btn btn-icon" onClick={onToggle}
        aria-label={mobile ? 'Open navigation' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
        <Toggle />
      </button>
      <div className="font-display page-title">{NAV_ITEMS.find(item => item.id === activePage)?.label}</div>
      <button className="btn btn-ghost site" title={`Observation location: ${location} · Open settings`}
        onClick={() => setActivePage('settings')}>
        <MapPin size={16} /><span>{location}</span><ChevronDown size={14} />
      </button>
      <DetectSite />
      <SiteClock settings={settings} />
      <StationStatus />
      <div className="tools">
        <Notifications />
        <button className="btn btn-icon" aria-label="Settings" onClick={() => setActivePage('settings')}><Settings /></button>
        <button className="btn search" aria-label="Open command palette" onClick={onSearch}>
          <Search size={17} /><kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>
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
