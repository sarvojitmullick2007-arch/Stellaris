import React from 'react';
import {
  Activity,
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Cpu,
  FileBarChart,
  History,
  Info,
  LayoutDashboard,
  Settings as SettingsIcon,
  Sparkles,
  Wind,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, group: 'Observatory' },
  { id: 'live', label: 'Live Monitoring', icon: Activity, group: 'Observatory' },
  { id: 'sky', label: 'Sky Analysis', icon: Camera, group: 'Observatory' },
  { id: 'aqi', label: 'Air Quality', icon: Wind, group: 'Observatory' },
  { id: 'astronomy', label: 'Astronomy Explorer', icon: Sparkles, group: 'Celestial Intelligence' },
  { id: 'planner', label: 'Observation Planner', icon: Compass, group: 'Celestial Intelligence' },
  { id: 'history', label: 'Historical Data', icon: History, group: 'Operations' },
  { id: 'reports', label: 'Reports', icon: FileBarChart, group: 'Operations' },
  { id: 'devices', label: 'Device Management', icon: Cpu, group: 'Operations' },
  { id: 'settings', label: 'Settings', icon: SettingsIcon, group: 'System' },
  { id: 'about', label: 'About STELLARIS', icon: Info, group: 'System' },
];

const GROUPS = ['Observatory', 'Celestial Intelligence', 'Operations', 'System'];

export default function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }) {
  const { activePage, setActivePage } = useApp();

  const handleSelect = (id) => {
    setActivePage(id);
    onCloseMobile?.();
  };

  return (
    <>
      <div
        className={`sidebar-backdrop ${mobileOpen ? 'open' : ''}`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />
      <aside
        className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Primary Navigation"
      >
        <div className="sidebar-brand">
          <div className="brand-lockup">
            <div className="brand-mark" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 28 28" fill="none">
                <circle cx="14" cy="14" r="10.5" stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="3 2.5" />
                <ellipse cx="14" cy="14" rx="11.5" ry="4.4" transform="rotate(-24 14 14)" stroke="#a78bfa" strokeOpacity="0.72" strokeWidth="1.15" />
                <circle cx="14" cy="14" r="3.8" fill="url(#stellarisCore)" />
                <circle cx="22.5" cy="9.4" r="1.5" fill="#67e8f9" />
                <defs>
                  <radialGradient id="stellarisCore" cx="35%" cy="35%" r="70%">
                    <stop offset="0%" stopColor="#e0f2fe" />
                    <stop offset="100%" stopColor="#3b82f6" />
                  </radialGradient>
                </defs>
              </svg>
            </div>
            {!collapsed && (
              <div>
                <div className="brand-title">STELLARIS</div>
                <div className="brand-sub">Celestial Console</div>
              </div>
            )}
          </div>

          <button
            className="btn btn-icon"
            onClick={mobileOpen ? onCloseMobile : onToggleCollapse}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {mobileOpen ? <X size={15} /> : collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        </div>

        <nav className="sidebar-nav">
          {GROUPS.map((group) => (
            <div key={group}>
              {!collapsed && <div className="nav-section-label">{group}</div>}
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    className={`nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => handleSelect(item.id)}
                    title={collapsed ? item.label : undefined}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <Icon size={16} style={{ flexShrink: 0 }} />
                    {!collapsed && <span>{item.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {!collapsed && (
          <div className="sidebar-footer">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)', fontWeight: 500 }}>
              <span className="dot dot-info" />
              <span>DE421 Ephemeris Ready</span>
            </div>
            <div style={{ marginTop: 3 }}>ESP32 · TSL2591 · OpenCV</div>
          </div>
        )}
      </aside>
    </>
  );
}
