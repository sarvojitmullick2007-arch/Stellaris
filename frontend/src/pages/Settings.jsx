import React, { useEffect, useState } from 'react';
import { RotateCcw, Save, Settings as SettingsIcon } from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';

const PRESET_SITES = [
  { label: 'Bengaluru, India', lat: 12.9716, lon: 77.5946, elev: 920, tz: 'Asia/Kolkata', city: 'Bengaluru' },
  { label: 'Kolkata, India', lat: 22.5726, lon: 88.3639, elev: 9, tz: 'Asia/Kolkata', city: 'Kolkata' },
  { label: 'Hanle Dark Sky Reserve, Ladakh', lat: 32.7794, lon: 78.9642, elev: 4500, tz: 'Asia/Kolkata', city: 'Leh' },
  { label: 'New Delhi, India', lat: 28.6139, lon: 77.2090, elev: 216, tz: 'Asia/Kolkata', city: 'Delhi' },
  { label: 'Mauna Kea, Hawaii', lat: 19.8207, lon: -155.4681, elev: 4205, tz: 'Pacific/Honolulu', city: 'Hilo' },
];

export default function Settings() {
  const { settings, setSettings, notify } = useApp();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) setForm({ ...settings });
  }, [settings]);

  if (!form) {
    return (
      <div className="card">
        <div className="skeleton" style={{ height: 140 }} />
      </div>
    );
  }

  const applyPreset = (preset) => {
    setForm((p) => ({
      ...p,
      location_name: preset.label,
      latitude: preset.lat,
      longitude: preset.lon,
      elevation_m: preset.elev,
      timezone: preset.tz,
      cpcb_city: preset.city,
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateSettings({
        location_name: form.location_name,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        elevation_m: Number(form.elevation_m),
        timezone: form.timezone,
        date_format: form.date_format,
        time_format: form.time_format,
        lux_unit: form.lux_unit,
        theme: form.theme || 'dark',
        refresh_interval_sec: Number(form.refresh_interval_sec),
        cpcb_city: form.cpcb_city,
      });
      setSettings(updated);
      notify('Observatory settings saved to database.', 'success');
    } catch (err) {
      notify(err.message || 'Validation failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="card">
        <div className="card-header" style={{ marginBottom: 10 }}>
          <div>
            <div className="card-title">Quick Site Presets</div>
            <div className="card-subtitle">Populate coordinates, elevation, timezone, and AQI city</div>
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {PRESET_SITES.map((p) => (
            <button key={p.label} type="button" className="btn" onClick={() => applyPreset(p)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <form className="card" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div>
            <div className="card-title"><SettingsIcon size={16} color="#38bdf8" /> Observatory & System Preferences</div>
            <div className="card-subtitle">Persisted in SQLite and applied to Skyfield ephemeris & AQI queries</div>
          </div>
        </div>

        <div className="grid-2">
          <div className="field">
            <label htmlFor="set-loc">Default Observation Location *</label>
            <input
              id="set-loc"
              className="input"
              required
              value={form.location_name}
              onChange={(e) => setForm({ ...form, location_name: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="set-city">CPCB / Air Quality City *</label>
            <input
              id="set-city"
              className="input"
              required
              value={form.cpcb_city}
              onChange={(e) => setForm({ ...form, cpcb_city: e.target.value })}
            />
          </div>
        </div>

        <div className="grid-4">
          <div className="field">
            <label htmlFor="set-lat">Latitude (-90 to 90)</label>
            <input
              id="set-lat"
              className="input mono"
              type="number"
              step="0.0001"
              min="-90"
              max="90"
              required
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="set-lon">Longitude (-180 to 180)</label>
            <input
              id="set-lon"
              className="input mono"
              type="number"
              step="0.0001"
              min="-180"
              max="180"
              required
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="set-elev">Elevation (m)</label>
            <input
              id="set-elev"
              className="input mono"
              type="number"
              step="1"
              min="-500"
              max="9000"
              required
              value={form.elevation_m}
              onChange={(e) => setForm({ ...form, elevation_m: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="set-tz">IANA Timezone</label>
            <input
              id="set-tz"
              className="input mono"
              required
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
            />
          </div>
        </div>

        <div className="grid-3">
          <div className="field">
            <label htmlFor="set-timefmt">Time Format</label>
            <select
              id="set-timefmt"
              className="select"
              value={form.time_format}
              onChange={(e) => setForm({ ...form, time_format: e.target.value })}
            >
              <option value="24h">24-hour</option>
              <option value="12h">12-hour</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="set-datefmt">Date Format</label>
            <select
              id="set-datefmt"
              className="select"
              value={form.date_format}
              onChange={(e) => setForm({ ...form, date_format: e.target.value })}
            >
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              <option value="DD-MM-YYYY">DD-MM-YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="set-refresh">Refresh Interval (sec)</label>
            <input
              id="set-refresh"
              className="input mono"
              type="number"
              min="2"
              max="300"
              value={form.refresh_interval_sec}
              onChange={(e) => setForm({ ...form, refresh_interval_sec: e.target.value })}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-primary" type="submit" disabled={saving}>
            <Save size={15} /> {saving ? 'Saving...' : 'Save Settings'}
          </button>
          <button className="btn" type="button" onClick={() => setForm({ ...settings })}>
            <RotateCcw size={15} /> Reset Unsaved Changes
          </button>
        </div>
      </form>
    </div>
  );
}
