import React, { useState } from 'react';
import { LocateFixed, LoaderCircle } from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import Modal from './Modal';

export default function DetectSite() {
  const { setSettings, notify } = useApp();
  const [site, setSite] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function detect() {
    if (!window.isSecureContext || !navigator.geolocation) {
      notify('Location requires HTTPS or localhost and a supported browser. You can enter a site in Settings.', 'error');
      return;
    }
    setBusy(true);
    setError('');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setBusy(false);
      const { latitude, longitude, altitude, accuracy } = coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        notify('No valid position returned. Your site is unchanged.', 'error');
        return;
      }
      setSite({
        latitude: Number(latitude.toFixed(2)),
        longitude: Number(longitude.toFixed(2)),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        elevation: Number.isFinite(altitude) ? Math.round(altitude) : null,
        accuracy: Math.ceil(accuracy),
      });
    }, ({ code }) => {
      setBusy(false);
      const reason = code === 1 ? 'Location permission denied.' : code === 3 ? 'Location request timed out.' : 'Position unavailable.';
      notify(reason + ' Your site is unchanged. Retry or use Settings.', 'error');
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }

  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const label = form.get('city').trim() || site.latitude + '° / ' + site.longitude + '°';
    setBusy(true);
    try {
      const updated = await api.updateSettings({
        location_name: label, cpcb_city: label,
        latitude: site.latitude, longitude: site.longitude,
        timezone: form.get('timezone').trim(), elevation_m: Number(form.get('elevation')),
      });
      setSettings(updated);
      setSite(null);
      notify('Observation site updated across STELLARIS.', 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="btn btn-icon detect-site" aria-label="Auto-detect location"
        title="Auto-detect location" disabled={busy} onClick={detect}>
        {busy ? <LoaderCircle className="spin" /> : <LocateFixed />}
      </button>
      {site && (
        <Modal label="Detected observation site" className="palette location-review"
          onClose={() => { if (!busy) setSite(null); }}>
          <form onSubmit={save}>
            <h2 className="section-heading">Use this observation site?</h2>
            <div className="mono">{site.latitude}° / {site.longitude}°</div>
            <div>Browser accuracy ±{site.accuracy} m. Coordinates are rounded to 0.01°.
              Saving replaces the shared site and uses these coordinates for weather and air quality.</div>
            <label className="field">City (optional, otherwise coordinates are shown)
              <input className="input" name="city" minLength={2} maxLength={120} />
            </label>
            <label className="field">Time zone (from this device)
              <input className="input" name="timezone" defaultValue={site.timezone} required />
            </label>
            <label className="field">Elevation in metres {site.elevation === null && '(unavailable, defaults to sea level)'}
              <input className="input" name="elevation" type="number" min="-500" max="9000"
                defaultValue={site.elevation ?? 0} required />
            </label>
            {error && <div role="alert">{error}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn" disabled={busy} onClick={() => setSite(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy}>Use location</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
