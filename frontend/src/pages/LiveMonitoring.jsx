import React, { useCallback, useEffect, useState } from 'react';
import { Activity, AlertCircle, Beaker, Cpu, Radio, RefreshCw, Sun } from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { InteractiveLineChart } from '../components/Charts';
import EmptyState from '../components/EmptyState';

export default function LiveMonitoring() {
  const { settings, formatTimestamp, lastSensorEvent, notify, refreshConnectionBadge } = useApp();
  const [demoMode, setDemoMode] = useState(false);
  const [latest, setLatest] = useState(null);
  const [history, setHistory] = useState([]);
  const [hours, setHours] = useState(24);
  const [selectedDevice, setSelectedDevice] = useState('');
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [latestRes, histRes, devRes] = await Promise.all([
        api.getLatestSensor(selectedDevice, demoMode),
        api.getSensorHistory({ deviceId: selectedDevice, hours, limit: 250, includeSimulated: demoMode }),
        api.getDevices(),
      ]);
      setLatest(latestRes);
      setHistory(histRes.readings || []);
      setDevices(devRes || []);
    } catch (err) {
      setLatest({ connection_status: 'unavailable' });
      setHistory([]);
      notify(err.message || 'Failed to load live sensor telemetry', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedDevice, demoMode, hours, notify]);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 10000);
    return () => clearInterval(timer);
  }, [loadData]);

  useEffect(() => {
    if (lastSensorEvent) {
      if (demoMode || !lastSensorEvent.is_simulated) {
        loadData();
      }
    }
  }, [lastSensorEvent, demoMode, loadData]);

  const handleGenerateDemo = async () => {
    setSimulating(true);
    try {
      await api.triggerDemoSample('DEMO-TSL2591');
      if (!demoMode) setDemoMode(true);
      await loadData();
      notify('Simulated demo reading recorded (tagged as simulated).', 'info');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSimulating(false);
    }
  };

  const statusMeta = (() => {
    const s = latest?.connection_status;
    if (s === 'unavailable') return { cls: 'badge-error', dot: 'dot-error', pulse: false, label: 'Connection unavailable' };
    if (s === 'connected') return { cls: 'badge-success', dot: 'dot-success', pulse: true, label: 'Hardware Live' };
    if (s === 'disconnected') return { cls: 'badge-warning', dot: 'dot-warning', pulse: false, label: 'Disconnected' };
    if (s === 'error') return { cls: 'badge-error', dot: 'dot-error', pulse: false, label: 'Sensor Error' };
    if (s === 'simulated') return { cls: 'badge-violet', dot: 'dot-info', pulse: false, label: 'Simulated Demo' };
    return { cls: 'badge-muted', dot: 'dot-muted', pulse: false, label: 'Awaiting Hardware' };
  })();

  const reading = latest?.reading;
  const validLux = reading && !['error', 'saturated'].includes(reading.sensor_status);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Observatory Telemetry Control Strip */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span className={`badge ${statusMeta.cls}`}>
            <span className={`dot ${statusMeta.dot} ${statusMeta.pulse ? 'pulse-ring' : ''}`} />
            {statusMeta.label}
          </span>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {latest?.status_message || 'Checking ESP32 + TSL2591 telemetry...'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <select
            className="select"
            style={{ width: 175 }}
            value={selectedDevice}
            onChange={(e) => setSelectedDevice(e.target.value)}
            aria-label="Filter by device"
          >
            <option value="">All Real Devices</option>
            {devices.map((d) => (
              <option key={d.device_id} value={d.device_id}>
                {d.name} ({d.device_id})
              </option>
            ))}
          </select>

          <select
            className="select"
            style={{ width: 120 }}
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
            aria-label="History window"
          >
            <option value={1}>Last 1h</option>
            <option value={6}>Last 6h</option>
            <option value={24}>Last 24h</option>
            <option value={168}>Last 7d</option>
          </select>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
            <input type="checkbox" checked={demoMode} onChange={(e) => setDemoMode(e.target.checked)} />
            <span>Include Demo Mode</span>
          </label>

          <button className="btn" onClick={handleGenerateDemo} disabled={simulating}>
            <Beaker size={14} /> {simulating ? 'Sending...' : 'Send Demo Sample'}
          </button>

          <button
            className="btn btn-primary"
            onClick={() => {
              loadData();
              refreshConnectionBadge();
            }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {demoMode && (
        <div className="notice-banner notice-warning">
          <Beaker size={16} color="#f59e0b" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Demo Mode Enabled:</strong> Simulated samples are displayed with <span className="mono">is_simulated=true</span>.
            Uncheck Demo Mode to monitor strictly authentic ESP32 + TSL2591 readings.
          </div>
        </div>
      )}

      {/* Luminous Scientific Sensor Stage */}
      <div className="grid-3">
        <div
          className="card card-luminous-cyan"
          style={{
            backgroundImage:
              'radial-gradient(circle at 85% 20%, rgba(56, 189, 248, 0.18), transparent 60%), linear-gradient(155deg, rgba(11, 20, 44, 0.86), rgba(6, 11, 26, 0.9))',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--highlight-cyan)', letterSpacing: '0.06em', textTransform: 'uppercase', fontWeight: 600 }}>
              Local Ambient Illuminance
            </span>
            <Sun size={18} color="#38bdf8" />
          </div>
          <div
            className="font-display"
            style={{
              fontSize: 40,
              fontWeight: 700,
              margin: '10px 0 6px',
              color: 'var(--starlight)',
              textShadow: reading ? '0 0 28px rgba(56, 189, 248, 0.32)' : 'none',
            }}
          >
            {validLux ? reading.lux.toFixed(3) : 'No data'}
            {validLux && <span style={{ fontSize: 16, fontWeight: 400, color: '#7dd3fc', marginLeft: 8 }}>lux</span>}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            {reading
              ? reading.is_simulated
                ? 'SIMULATED DEMO VALUE (Not Hardware)'
                : `Node ${reading.device_id} · Sensor Status: ${reading.sensor_status}`
              : 'Awaiting TSL2591 packet from ESP32'}
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>TSL2591 Dual-Diode Channels</span>
            <Cpu size={16} color="#a78bfa" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginTop: 14 }}>
            <div style={{ padding: 9, borderRadius: 8, background: 'rgba(56, 189, 248, 0.06)', border: '1px solid rgba(56, 189, 248, 0.18)' }}>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Full Spec</div>
              <div className="font-display mono" style={{ fontSize: 18, fontWeight: 700 }}>
                {reading?.full_spectrum_raw ?? '—'}
              </div>
            </div>
            <div style={{ padding: 9, borderRadius: 8, background: 'rgba(139, 92, 246, 0.06)', border: '1px solid rgba(139, 92, 246, 0.18)' }}>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Infrared</div>
              <div className="font-display mono" style={{ fontSize: 18, fontWeight: 700 }}>
                {reading?.ir_raw ?? '—'}
              </div>
            </div>
            <div style={{ padding: 9, borderRadius: 8, background: 'rgba(96, 165, 250, 0.06)', border: '1px solid rgba(96, 165, 250, 0.18)' }}>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Visible</div>
              <div className="font-display mono" style={{ fontSize: 18, fontWeight: 700 }}>
                {reading?.visible_raw ?? '—'}
              </div>
            </div>
          </div>
          <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 12 }}>
            Gain: {reading?.gain || '—'} · Integration: {reading?.integration_time_ms ? `${reading.integration_time_ms} ms` : '—'}
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>Telemetry Timestamp & Scope</span>
            <Radio size={16} color="#60a5fa" />
          </div>
          <div className="mono" style={{ fontSize: 14.5, fontWeight: 600, marginTop: 12, color: 'var(--starlight)' }}>
            {reading ? formatTimestamp(reading.recorded_at) : 'No packet received'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 10 }}>
            <AlertCircle size={13} color="#38bdf8" style={{ verticalAlign: 'middle', marginRight: 5 }} />
            {latest?.measurement_note}
          </div>
        </div>
      </div>

      {/* Live Cyan & Electric Blue Telemetry Chart */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Live Illuminance Telemetry Stream (lux)</div>
            <div className="card-subtitle">
              {history.length} packet(s) received · Ingestion endpoint <span className="mono">POST /api/sensors/readings</span>
            </div>
          </div>
        </div>
        {history.length > 0 ? (
          <InteractiveLineChart
            data={history.filter(r => !['error', 'saturated'].includes(r.sensor_status)).map((r) => ({
              label: new Date(r.recorded_at).toLocaleTimeString([], { timeZone: settings?.timezone, hour: '2-digit', minute: '2-digit', second: '2-digit' }),
              lux: r.lux,
            }))}
            xKey="label"
            series={[{ key: 'lux', label: 'Ambient Lux', color: '#38bdf8' }]}
            unit=" lux"
            height={260}
          />
        ) : (
          <EmptyState
            icon={Activity}
            title="Awaiting ESP32 + TSL2591 sensor telemetry"
            description="No real readings have been received in this time window. Configure your ESP32 in Device Management or click 'Send Demo Sample' to test with labelled demo data."
          />
        )}
      </div>

      {/* Historical Readings Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Telemetry Packet Log</div>
            <div className="card-subtitle">Most recent stored readings first</div>
          </div>
        </div>
        {history.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Device ID</th>
                  <th>Illuminance (lux)</th>
                  <th>Status</th>
                  <th>Source</th>
                  <th>Location</th>
                </tr>
              </thead>
              <tbody>
                {[...history].reverse().slice(0, 25).map((r) => (
                  <tr key={r.id}>
                    <td className="mono">{formatTimestamp(r.recorded_at)}</td>
                    <td className="mono">{r.device_id}</td>
                    <td className="mono" style={{ color: '#7dd3fc' }}><strong>{['error', 'saturated'].includes(r.sensor_status) ? 'Unavailable' : r.lux.toFixed(3)}</strong></td>
                    <td>{r.sensor_status}</td>
                    <td>
                      <span className={`badge ${r.is_simulated ? 'badge-violet' : 'badge-success'}`}>
                        {r.is_simulated ? 'Simulated' : 'Hardware'}
                      </span>
                    </td>
                    <td>{r.location || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No stored packets in selected filter.</div>
        )}
      </div>
    </div>
  );
}
