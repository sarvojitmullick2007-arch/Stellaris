import React, { useState } from 'react';
import { LocateFixed, LoaderCircle } from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import Modal from './Modal';

export default function DetectSite() {
  const { setSettings, setActivePage, notify } = useApp();
  const [help, setHelp] = useState('');
  const [places, setPlaces] = useState([]);
  const [site, setSite] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function detect() {
    setError('');
    setPlaces([]);
    if (!window.isSecureContext || !navigator.geolocation) {
      setHelp('Open STELLARIS over HTTPS or localhost in a browser that supports location.');
      return;
    }
    if (document.featurePolicy?.allowsFeature('geolocation') === false) {
      setHelp('This page blocks location access. Try opening STELLARIS directly in a new browser tab.');
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setBusy(false);
      setHelp('');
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
      setHelp(code === 1
        ? 'Location access was denied. Open the site controls beside the address bar, allow Location for ' + window.location.host + ' and retry. If it is already allowed, check your device location settings.'
        : 'Could not get a position. Check device location services and try again.');
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }

  async function search(event) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get('place').trim();
    setBusy(true);
    setError('');
    setPlaces([]);
    try {
      const params = new URLSearchParams({ name, count: 5, language: 'en' });
      const response = await fetch('https://geocoding-api.open-meteo.com/v1/search?' + params,
        { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error();
      const data = await response.json();
      const matches = (data.results || []).filter(p => p.timezone && Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
      if (!matches.length) setError('No matching city. Try another spelling.');
      setPlaces(matches);
    } catch {
      setError('City search unavailable. Enter coordinates in Settings.');
    } finally {
      setBusy(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const label = form.get('city').trim() || site.latitude + '° / ' + site.longitude + '°';
    setBusy(true);
    try {
      const updated = await api.updateSettings({
        location_name: label, cpcb_city: label.split(',')[0].trim(),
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
      {help && (
        <Modal label="Location options" className="palette location-review"
          onClose={() => { if (!busy) setHelp(''); }}>
          <form onSubmit={search}>
            <h2 className="section-heading">Location options</h2>
            <div role="status">{help}</div>
            <div>Your saved site is unchanged.</div>
            <button type="button" className="btn" disabled={busy} onClick={detect}>Retry auto-detect</button>
            <label className="field">Or search by city without GPS
              <input name="place" className="input" required minLength={2} placeholder="City or town" />
            </label>
            <div>Search sends the entered name to Open-Meteo. Choose a result to review it.</div>
            <button className="btn btn-primary" disabled={busy}>Search cities</button>
            {error && <div role="alert">{error}</div>}
            {places.map(place => (
              <button type="button" key={place.id} className="btn" onClick={() => {
                setHelp('');
                setSite({ city: [place.name, place.country].filter(Boolean).join(', '),
                  latitude: +place.latitude.toFixed(2), longitude: +place.longitude.toFixed(2),
                  elevation: Number.isFinite(place.elevation) ? Math.round(place.elevation) : null,
                  timezone: place.timezone });
              }}>{[place.name, place.admin1, place.country].filter(Boolean).join(', ')}</button>
            ))}
            <button type="button" className="btn" disabled={busy} onClick={() => {
              setHelp(''); setActivePage('settings');
            }}>Enter coordinates in Settings</button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setHelp('')}>Cancel</button>
          </form>
        </Modal>
      )}
      {site && (
        <Modal label="Detected observation site" className="palette location-review"
          onClose={() => { if (!busy) setSite(null); }}>
          <form onSubmit={save}>
            <h2 className="section-heading">Use this observation site?</h2>
            <div className="mono">{site.latitude}° / {site.longitude}°</div>
            <div>{site.city ? 'Approximate city centre.' : 'Browser accuracy ±' + site.accuracy + ' m.'} Coordinates are rounded to 0.01°.
              Saving replaces the shared site and uses these coordinates for weather and air quality.</div>
            <label className="field">City (optional, otherwise coordinates are shown)
              <input className="input" name="city" defaultValue={site.city} minLength={2} maxLength={120} />
            </label>
            <label className="field">Time zone ({site.city ? 'city' : 'device'})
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
