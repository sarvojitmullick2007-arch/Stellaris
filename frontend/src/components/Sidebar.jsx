import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Modal from './Modal';
import {
  Activity,
  Camera,
  Radio,
  Compass,
  Cpu,
  FileBarChart,
  History,
  Info,
  LayoutDashboard,
  Settings as SettingsIcon,
  Telescope,
  Wind,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, group: 'Observatory' },
  { id: 'live', label: 'Live Monitoring', icon: Activity, group: 'Observatory' },
  { id: 'sky', label: 'Sky Analysis', icon: Camera, group: 'Observatory' },
  { id: 'aqi', label: 'Air Quality', icon: Wind, group: 'Observatory' },
  { id: 'astronomy', label: 'Astronomy Explorer', icon: Telescope, group: 'Celestial Intelligence' },
  { id: 'planner', label: 'Observation Planner', icon: Compass, group: 'Celestial Intelligence' },
  { id: 'history', label: 'Historical Data', icon: History, group: 'Operations' },
  { id: 'reports', label: 'Reports', icon: FileBarChart, group: 'Operations' },
  { id: 'devices', label: 'Device Management', icon: Cpu, group: 'Operations' },
  { id: 'settings', label: 'Settings', icon: SettingsIcon, group: 'System' },
  { id: 'about', label: 'About STELLARIS', icon: Info, group: 'System' },
];

const GROUPS = ['Observatory', 'Celestial Intelligence', 'Operations', 'System'];


const states = {
  connected: ['Connected', 'success'],
  awaiting_data: ['Awaiting sensor', 'muted'],
  disconnected: ['Offline', 'warning'],
  error: ['Sensor error', 'error'],
  unavailable: ['Connection unavailable', 'error'],
};

export function StationStatus() {
  const { espStatus, wsStatus } = useApp();
  const [simulationActive, setSimulationActive] = useState(false);
  useEffect(() => {
    const listener = event => setSimulationActive(event.detail);
    window.addEventListener('stellaris-simulation', listener);
    return () => window.removeEventListener('stellaris-simulation', listener);
  }, []);
  const [label, tone] = states[espStatus] || states.unavailable;
  return (
    <span className="station" title={`Station: ${label} · WebSocket: ${wsStatus}`}>
      <span className={`dot dot-${tone}`} />
      <span>{simulationActive ? "Simulated readings active" : espStatus === "connected" ? "ESP32 connected" : label}</span>
    </span>
  );
}

function NavButton({ item, collapsed, current, onSelect }) {
  const [top, setTop] = useState(null);
  const show = (e) => setTop(e.currentTarget.getBoundingClientRect().top + 20);
  const hide = () => setTop(null);
  return (
    <button className="nav-item" aria-current={current ? 'page' : undefined}
      aria-label={item.label} onClick={() => { hide(); onSelect(item.id); }}
      onFocus={show} onBlur={hide} onMouseEnter={show} onMouseLeave={hide}
      onKeyDown={(e) => { if (e.key === 'Escape') hide(); }}>
      <item.icon size={18} />
      <span>{item.label}</span>
      {collapsed && top !== null && createPortal(
        <span className="nav-tip" role="tooltip" style={{ top }}>{item.label}</span>, document.body
      )}
    </button>
  );
}

export default function Sidebar({ collapsed, onClose }) {
  const { activePage, setActivePage } = useApp();
  const select = (id) => {
    setActivePage(id);
    onClose?.();
  };

  const content = (
    <aside className={collapsed ? 'sidebar collapsed' : 'sidebar'}>
      <div className="sidebar-brand">
        <img src="/stellaris.svg" width="36" height="36" alt="" />
        <span className="font-display">STELLARIS</span>
        {onClose && <button className="btn btn-icon" aria-label="Close navigation" onClick={onClose}><X /></button>}
      </div>
      <nav aria-label="Primary">
        {GROUPS.map(group => (
          <div key={group}>
            <div className="category">{group}</div>
            {NAV_ITEMS.filter(item => item.group === group).map(item => (
              <NavButton key={item.id} item={item} collapsed={collapsed}
                current={activePage === item.id} onSelect={select} />
            ))}
          </div>
        ))}
      </nav>
      <footer className="sidebar-footer">
        <Radio size={18} />
        <div>
          <StationStatus />
        </div>
      </footer>
    </aside>
  );
  return onClose
    ? <Modal className="drawer" label="Navigation" onClose={onClose}>{content}</Modal>
    : content;
}
