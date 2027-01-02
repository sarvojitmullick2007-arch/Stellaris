import ViewingForecast from './ViewingForecast';
import React, { useEffect, useRef, useState } from 'react';
import { getStoredToken, resolveApiUrl } from '../api/client';

export default function TemporarySensor({ deviceId, realEvent, onChange, latest, settings }) {
  const [active, setActive] = useState(false);
  const [sample, setSample] = useState(null);
  const [message, setMessage] = useState('Start temporary readings with a fresh ESP32 heartbeat.');
  const generation = useRef(0);
  useEffect(() => {
    onChange({ active, sample });
    window.dispatchEvent(new CustomEvent('stellaris-simulation', { detail: active && !!sample }));
    return () => window.dispatchEvent(new CustomEvent('stellaris-simulation', { detail: false }));
  }, [active, sample, onChange]);
  useEffect(() => { setActive(false); setSample(null); }, [deviceId]);
  useEffect(() => {
    if (realEvent && !realEvent.is_simulated) {
      setActive(false);
      setMessage('Real telemetry received. Simulation stopped.');
    }
  }, [realEvent]);
  useEffect(() => {
    if (!active) return;
    const id = ++generation.current;
    let timer, expiry;
    const controller = new AbortController();
    const update = async () => {
      try {
        const token = getStoredToken();
        const response = await fetch(resolveApiUrl(`/api/sensors/simulation/sample?device_id=${encodeURIComponent(deviceId || '')}`), {
          method: 'POST', credentials: 'include', signal: controller.signal,
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || 'Simulation unavailable');
        if (generation.current !== id) return;
        data.reading.recorded_at = new Date().toISOString();
        data.reading.id = data.reading.recorded_at;
        setSample(data);
        setMessage('');
        clearTimeout(expiry);
        expiry = setTimeout(() => { setActive(false); setMessage('Heartbeat expired. Previous simulation is stale.'); }, Math.max(0, Date.parse(data.expires_at) - Date.now()));
        timer = setTimeout(update, 10000);
      } catch (error) {
        if (generation.current === id && error.name !== 'AbortError') {
          setActive(false); setMessage(error.message);
        }
      }
    };
    update();
    return () => { generation.current++; controller.abort(); clearTimeout(timer); clearTimeout(expiry); };
  }, [active, deviceId]);
  return <section className="card" aria-label="Temporary sensor simulation">
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
      <button className="btn btn-primary" disabled={active} onClick={() => { setSample(null); setActive(true); }}>Live Readings</button>
      {active && <button className="btn" onClick={() => { setActive(false); setMessage('Stopped. Previous simulation is stale.'); }}>Stop</button>}
      <ViewingForecast
        key={[deviceId, settings?.latitude, settings?.longitude, settings?.timezone, settings?.elevation_m, settings?.location_name, active].join('|')}
        sample={active ? sample : null} latest={latest} active={active} deviceId={deviceId} />
      <span className="badge badge-warning">Simulated sensor data{sample && !active ? ' · Stale' : ''}</span>
    </div>
    {message && <p role="status" style={{ marginTop: 12 }}>{message}</p>}
    {sample && <>
      <div className="grid-3" style={{ marginTop: 12 }}>
        {Object.entries({ 'Simulated lux': sample.reading.lux, 'Infrared raw counts': sample.reading.ir_raw,
          'Full-spectrum raw counts': sample.reading.full_spectrum_raw, 'Visible raw counts': sample.reading.visible_raw,
          Gain: sample.reading.gain, 'Integration time (ms)': sample.reading.integration_time_ms }).map(([label, value]) =>
          <div key={label}><small>{label}</small><div className="mono">{value}</div></div>)}
      </div>
    </>}
  </section>;
}
