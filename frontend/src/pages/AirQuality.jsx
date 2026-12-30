import React, { useCallback, useEffect, useState } from 'react';
import { Info, PlusCircle, RefreshCw, Wind } from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import StatCard from '../components/StatCard';
import { InteractiveLineChart } from '../components/Charts';
import EmptyState from '../components/EmptyState';

export default function AirQuality() {
  const { settings, formatTimestamp, notify } = useApp();
  const [current, setCurrent] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [manualForm, setManualForm] = useState({
    location: '',
    station_name: '',
    aqi: '',
    pm25: '',
    pm10: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const loadAqi = useCallback(async () => {
    try {
      const [cur, hist] = await Promise.all([
        api.getCurrentAqi({ city: settings?.cpcb_city || '' }),
        api.getAqiHistory('', 100),
      ]);
      setCurrent(cur);
      setHistory(hist.records || []);
    } catch (err) {
      notify(err.message || 'Failed to load air quality data', 'error');
    } finally {
      setLoading(false);
    }
  }, [settings, notify]);

  useEffect(() => {
    loadAqi();
  }, [loadAqi]);

  useEffect(() => {
    if (settings?.cpcb_city && !manualForm.location) {
      setManualForm((prev) => ({ ...prev, location: settings.cpcb_city }));
    }
  }, [settings, manualForm.location]);

  const handleRefreshLive = async () => {
    setRefreshing(true);
    try {
      const res = await api.refreshAqi(settings?.cpcb_city || '');
      setCurrent(res);
      setHistory((await api.getAqiHistory('', 100)).records || []);
      notify(res.status_message || 'Air quality provider queried.', res.data_mode === 'unavailable' ? 'info' : 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!manualForm.location.trim() || manualForm.aqi === '') {
      notify('Location and AQI value are required.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        location: manualForm.location.trim(),
        station_name: manualForm.station_name.trim() || 'Manual CPCB Station Log',
        aqi: Number(manualForm.aqi),
        pm25: manualForm.pm25 !== '' ? Number(manualForm.pm25) : null,
        pm10: manualForm.pm10 !== '' ? Number(manualForm.pm10) : null,
      };
      const saved = await api.submitManualAqi(payload);
      setCurrent(saved);
      setManualForm((p) => ({ ...p, aqi: '', pm25: '', pm10: '' }));
      await loadAqi();
      notify('Manual CPCB reading saved to database.', 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const modeBadge = (mode) => {
    if (mode === 'live') return { cls: 'badge-success', text: 'Live Provider Data' };
    if (mode === 'cached') return { cls: 'badge-info', text: 'Cached Data' };
    if (mode === 'manual') return { cls: 'badge-violet', text: 'Manually Entered' };
    return { cls: 'badge-muted', text: 'Unavailable' };
  };

  const aqiTone = (cat) => {
    if (!cat || cat === 'Unavailable') return 'muted';
    if (cat === 'Good' || cat === 'Satisfactory') return 'success';
    if (cat === 'Moderate') return 'warning';
    return 'error';
  };

  const badge = modeBadge(current?.data_mode);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="notice-banner">
        <Info size={16} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Environmental Indicator Scope:</strong> CPCB AQI and PM2.5 characterize particulate air pollution
          and potential aerosol haze, not cloud cover or astronomical seeing. Categories follow the Indian CPCB NAQI
          scale (Good 0–50, Satisfactory 51–100, Moderate 101–200, Poor 201–300, Very Poor 301–400, Severe 401–500).
        </div>
      </div>

      {/* Top Action & Status Card */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className={`badge ${badge.cls}`}>{badge.text}</span>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {current?.status_message || (loading ? 'Loading air quality status...' : 'Ready')}
          </span>
        </div>

        <button className="btn btn-primary" onClick={handleRefreshLive} disabled={refreshing}>
          <RefreshCw size={14} className={refreshing ? 'spin' : ''} />{' '}
          {refreshing ? 'Querying Providers...' : 'Refresh Live Feed'}
        </button>
      </div>

      {/* 4 Key Metrics */}
      <div className="grid-4">
        <StatCard
          title="Air Quality Index (NAQI)"
          accent="violet"
          icon={Wind}
          value={current?.aqi !== null && current?.aqi !== undefined ? Math.round(current.aqi) : 'Unavailable'}
          badge={current?.aqi_category || 'Unavailable'}
          badgeTone={aqiTone(current?.aqi_category)}
          subtitle={current?.location || settings?.cpcb_city || '—'}
          footer={`Mode: ${current?.data_mode || 'unavailable'}`}
        />
        <StatCard
          title="PM2.5 Concentration"
          accent="cyan"
          value={current?.pm25 !== null && current?.pm25 !== undefined ? current.pm25.toFixed(1) : 'Unavailable'}
          unit={current?.pm25 !== null && current?.pm25 !== undefined ? 'µg/m³' : ''}
          subtitle="Fine particulate matter (< 2.5 µm)"
          footer={current?.station_name || 'No monitoring station selected'}
        />
        <StatCard
          title="PM10 Concentration"
          accent="blue"
          value={current?.pm10 !== null && current?.pm10 !== undefined ? current.pm10.toFixed(1) : 'Unavailable'}
          unit={current?.pm10 !== null && current?.pm10 !== undefined ? 'µg/m³' : ''}
          subtitle="Coarse particulate matter (< 10 µm)"
          footer={`Source: ${current?.source_name || 'None'}`}
        />
        <StatCard
          title="Last Updated"
          accent="slate"
          value={current?.recorded_at ? new Date(current.recorded_at).toLocaleTimeString([], { timeZone: settings?.timezone, hour: '2-digit', minute: '2-digit' }) : '—'}
          subtitle={current?.recorded_at ? formatTimestamp(current.recorded_at) : 'No stored timestamp'}
          footer={`Provider: ${current?.source_name || 'Unavailable'}`}
        />
      </div>

      {/* Trend Charts */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">AQI Trend</div>
              <div className="card-subtitle">Stored CPCB / provider / manual AQI history</div>
            </div>
          </div>
          <InteractiveLineChart
            data={history.map((r) => ({
              label: new Date(r.recorded_at).toLocaleDateString([], { timeZone: settings?.timezone, month: 'short', day: 'numeric', hour: '2-digit' }),
              aqi: r.aqi,
            }))}
            xKey="label"
            series={[{ key: 'aqi', label: 'NAQI', color: '#8b5cf6' }]}
            height={220}
          />
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">PM2.5 Trend (µg/m³)</div>
              <div className="card-subtitle">Stored fine particulate readings</div>
            </div>
          </div>
          <InteractiveLineChart
            data={history.map((r) => ({
              label: new Date(r.recorded_at).toLocaleDateString([], { timeZone: settings?.timezone, month: 'short', day: 'numeric', hour: '2-digit' }),
              pm25: r.pm25,
            }))}
            xKey="label"
            series={[{ key: 'pm25', label: 'PM2.5 (µg/m³)', color: '#38bdf8' }]}
            unit=" µg/m³"
            height={220}
          />
        </div>
      </div>

      {/* Manual CPCB Log & Historical Table */}
      <div className="grid-2">
        <form className="card" onSubmit={handleManualSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card-header" style={{ marginBottom: 4 }}>
            <div>
              <div className="card-title">
                <PlusCircle size={16} color="#38bdf8" /> Log Verified CPCB Station Reading
              </div>
              <div className="card-subtitle">
                Fallback when CPCB API key or network feed is unavailable (tagged as Manual Entry)
              </div>
            </div>
          </div>

          <div className="grid-2">
            <div className="field">
              <label htmlFor="aqi-loc">City / Location *</label>
              <input
                id="aqi-loc"
                className="input"
                value={manualForm.location}
                onChange={(e) => setManualForm({ ...manualForm, location: e.target.value })}
                placeholder="e.g. Bengaluru"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="aqi-station">Monitoring Station</label>
              <input
                id="aqi-station"
                className="input"
                value={manualForm.station_name}
                onChange={(e) => setManualForm({ ...manualForm, station_name: e.target.value })}
                placeholder="e.g. Hebbal CPCB"
              />
            </div>
          </div>

          <div className="grid-3">
            <div className="field">
              <label htmlFor="aqi-val">CPCB AQI (0–500) *</label>
              <input
                id="aqi-val"
                className="input"
                type="number"
                min="0"
                max="500"
                step="1"
                value={manualForm.aqi}
                onChange={(e) => setManualForm({ ...manualForm, aqi: e.target.value })}
                placeholder="e.g. 68"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="aqi-pm25">PM2.5 (µg/m³)</label>
              <input
                id="aqi-pm25"
                className="input"
                type="number"
                min="0"
                step="0.1"
                value={manualForm.pm25}
                onChange={(e) => setManualForm({ ...manualForm, pm25: e.target.value })}
                placeholder="e.g. 24.5"
              />
            </div>
            <div className="field">
              <label htmlFor="aqi-pm10">PM10 (µg/m³)</label>
              <input
                id="aqi-pm10"
                className="input"
                type="number"
                min="0"
                step="0.1"
                value={manualForm.pm10}
                onChange={(e) => setManualForm({ ...manualForm, pm10: e.target.value })}
                placeholder="e.g. 46.0"
              />
            </div>
          </div>

          <button className="btn btn-primary" type="submit" disabled={submitting} style={{ alignSelf: 'flex-start' }}>
            {submitting ? 'Saving...' : 'Save Manual Reading'}
          </button>
        </form>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Stored Air Quality History</div>
              <div className="card-subtitle">Distinguishing live, cached, and manual records</div>
            </div>
          </div>
          {history.length > 0 ? (
            <div className="table-wrap" style={{ maxHeight: 270, overflowY: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>AQI</th>
                    <th>Category</th>
                    <th>PM2.5</th>
                    <th>Mode</th>
                  </tr>
                </thead>
                <tbody>
                  {[...history].reverse().slice(0, 20).map((r) => (
                    <tr key={r.id}>
                      <td className="mono">{formatTimestamp(r.recorded_at)}</td>
                      <td className="mono"><strong>{r.aqi ?? '—'}</strong></td>
                      <td>{r.aqi_category}</td>
                      <td className="mono">{r.pm25 !== null ? `${r.pm25.toFixed(1)}` : '—'}</td>
                      <td>
                        <span className={`badge ${r.data_mode === 'live' ? 'badge-success' : r.data_mode === 'manual' ? 'badge-violet' : 'badge-info'}`}>
                          {r.data_mode}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={Wind}
              title="No air-quality history yet"
              description="Click Refresh Live Feed or log a CPCB reading manually to build historical trends."
            />
          )}
        </div>
      </div>
    </div>
  );
}
