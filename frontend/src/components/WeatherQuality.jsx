import React, { useEffect, useRef, useState } from 'react';
import { CloudSun, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { getSiteWeather } from '../api/weather';
import './WeatherQuality.css';

const fields = [
  ['cloudcover', 'Cloud cover', '%'],
  ['visibility', 'Visibility', 'km'],
  ['humidity', 'Humidity', '%'],
];

export default function WeatherQuality(props) {
  // Discard the old result immediately when the planner changes sites or dates.
  const { latitude, longitude, location, day } = props;
  return <Prediction key={JSON.stringify([latitude, longitude, location, day])} {...props} />;
}

function Prediction({ latitude, longitude, location, day }) {
  const [manual, setManual] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const pending = useRef(null);
  const valid = latitude != null && longitude != null && latitude !== '' && longitude !== ''
    && Math.abs(Number(latitude)) <= 90 && Math.abs(Number(longitude)) <= 180;
  useEffect(() => () => pending.current?.abort(), []);

  async function predict(input) {
    const controller = new AbortController();
    pending.current = controller;
    const timer = setTimeout(() => controller.abort(), 15000);
    setBusy(true);
    setError('');
    setResult(null);
    let source = input;
    try {
      source ??= await getSiteWeather(latitude, longitude, day, controller.signal);
      const prediction = await api.predictQuality(source.weather, controller.signal);
      setResult({ ...source, ...prediction });
    } catch (err) {
      setError(controller.signal.aborted ? 'Request timed out. Please retry.'
        : err.message === 'Failed to fetch'
          ? source ? 'Prediction service unreachable.' : 'Weather service unreachable. Retry or enter daily values.'
          : err.message);
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    predict({ date: day, weather: Object.fromEntries(fields.map(([key]) => [key, Number(form.get(key))])) });
  }

  return (
    <section className="card quality" aria-label="Daily observing quality" aria-busy={busy}>
      <div className="quality-row">
        <div>
          <h2 className="card-title"><CloudSun size={18} color="var(--data)" /> Daily observing quality</h2>
          <div className="card-subtitle">{location || 'Observation site'} · {result?.date || day || 'Today'} · Kolkata-trained model</div>
        </div>
        <div className="quality-actions">
          <button className="btn btn-ghost" disabled={busy} onClick={() => {
            setManual(!manual); setResult(null); setError('');
          }}>{manual ? 'Use forecast' : 'Enter weather'}</button>
          {!manual && <button className="btn btn-primary" disabled={busy || !valid} onClick={() => predict()}>
            <RefreshCw size={14} className={busy ? 'spin' : ''} />
            {busy ? 'Checking…' : result ? 'Refresh estimate' : 'Fetch weather & predict'}
          </button>}
        </div>
      </div>
      {manual ? (
        <form onSubmit={submit} onChange={() => { setResult(null); setError(''); }}>
          {fields.map(([key, label, unit]) => (
            <label className="field" key={key}>{label} ({unit})
              <input className="input mono" name={key} type="number" required min="0"
                max={unit === '%' ? 100 : undefined} step="any" disabled={busy} />
            </label>
          ))}
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Checking…' : 'Predict from daily values'}</button>
        </form>
      ) : (
        <p>{valid ? <>Fetching shares coordinates rounded to 0.01° with <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> for daily weather averages.</>
          : 'Enter valid site coordinates to fetch weather.'}</p>
      )}
      {error && <div role="alert">{error}</div>}
      {result && (
        <div role="status">
          <dl>
            <div><dt>Model estimate</dt><dd>{result.predicted_label}</dd></div>
            {fields.map(([key, label, unit]) => (
              <div key={key}><dt>{label}</dt><dd>{result.weather[key].toFixed(1)} {unit}</dd></div>
            ))}
          </dl>
          {result.atypical_features?.length > 0 && (
            <p style={{ color: 'var(--status-warning)' }}>
              Use caution. {fields.filter(([key]) => result.atypical_features.includes(key))
                .map(([, label]) => label).join(', ')} — more than three standard deviations from the training average.
            </p>
          )}
          {!result.atypical_features && <p>Ratings may be unreliable when weather differs from the Kolkata training data.</p>}
          <p>{manual ? 'Manual daily inputs' : 'Open-Meteo hourly forecast averages'} · Weather only. This estimate excludes darkness, moonlight and local sensor readings.</p>
        </div>
      )}
    </section>
  );
}
