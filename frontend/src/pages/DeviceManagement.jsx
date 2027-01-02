import React, { useCallback, useEffect, useState } from 'react';
import { Cpu, Edit3, Eye, Plus, Terminal, Trash2 } from 'lucide-react';
import { api, resolveApiUrl } from '../api/client';
import { useApp } from '../context/AppContext';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';

export default function DeviceManagement() {
  const { formatTimestamp, notify, refreshConnectionBadge } = useApp();
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    device_id: '',
    name: '',
    sensor_type: 'TSL2591',
    location: '',
    firmware_version: '1.0.0',
  });
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [logs, setLogs] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadDevices = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.getDevices();
      setDevices(list);
    } catch (err) {
      notify(err.message || 'Failed to load devices', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.createDevice(form);
      setForm({ device_id: '', name: '', sensor_type: 'TSL2591', location: '', firmware_version: '1.0.0' });
      await loadDevices();
      notify('Device registered.', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleRename = async (deviceId) => {
    if (!editName.trim()) return;
    try {
      await api.updateDevice(deviceId, { name: editName.trim() });
      setEditingId(null);
      await loadDevices();
      notify('Device renamed.', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteDevice(deleteTarget.device_id);
      if (selectedDevice?.device_id === deleteTarget.device_id) setSelectedDevice(null);
      setDeleteTarget(null);
      await loadDevices();
      refreshConnectionBadge();
      notify('Device removed.', 'info');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const inspectDevice = async (dev) => {
    setSelectedDevice(dev);
    try {
      const res = await api.getDeviceLogs(dev.device_id);
      setLogs(res.logs || []);
    } catch {
      setLogs([]);
    }
  };

  const statusBadge = (st) => {
    if (st === 'connected') return 'badge-success';
    if (st === 'disconnected') return 'badge-warning';
    if (st === 'error') return 'badge-error';
    return 'badge-muted';
  };

  const readingsEndpoint = resolveApiUrl('/api/sensors/readings').startsWith('http')
    ? resolveApiUrl('/api/sensors/readings')
    : `http://${window.location.hostname}:8000/api/sensors/readings`;
  const curlExample = `curl -X POST ${readingsEndpoint} \\
  -H "Content-Type: application/json" \\
  -d '{"device_id":"ESP32-OBS-01","lux":0.42,"ir_raw":12,"full_spectrum_raw":44,"visible_raw":32,"gain":"HIGH","integration_time_ms":400,"sensor_status":"ok"}'`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="grid-2">
        {/* Register Device Form */}
        <form className="card" onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div>
              <div className="card-title"><Plus size={16} color="#38bdf8" /> Register ESP32 Sensor Node</div>
              <div className="card-subtitle">Status stays &quot;awaiting_data&quot; until real packets arrive</div>
            </div>
          </div>

          <div className="grid-2">
            <div className="field">
              <label htmlFor="dev-id">Device ID *</label>
              <input
                id="dev-id"
                className="input mono"
                required
                pattern="[A-Za-z0-9_\-]{2,64}"
                placeholder="ESP32-OBS-01"
                value={form.device_id}
                onChange={(e) => setForm({ ...form, device_id: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="dev-name">Display Name *</label>
              <input
                id="dev-name"
                className="input"
                required
                placeholder="Rooftop Sky Node"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
          </div>

          <div className="grid-3">
            <div className="field">
              <label htmlFor="dev-sensor">Sensor Type</label>
              <input
                id="dev-sensor"
                className="input"
                value={form.sensor_type}
                onChange={(e) => setForm({ ...form, sensor_type: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="dev-loc">Location</label>
              <input
                id="dev-loc"
                className="input"
                placeholder="Observatory Deck"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="dev-fw">Firmware</label>
              <input
                id="dev-fw"
                className="input mono"
                value={form.firmware_version}
                onChange={(e) => setForm({ ...form, firmware_version: e.target.value })}
              />
            </div>
          </div>

          <button className="btn btn-primary" type="submit" style={{ alignSelf: 'flex-start' }}>
            <Plus size={14} /> Add Device
          </button>
        </form>

        {/* Connection Instructions */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div>
              <div className="card-title"><Terminal size={16} color="#a78bfa" /> ESP32 + TSL2591 Wi-Fi Setup</div>
              <div className="card-subtitle">I2C wiring & REST ingestion guide</div>
            </div>
          </div>
          <ol style={{ paddingLeft: 18, fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <li>Wire TSL2591 to ESP32: <span className="mono">VIN→3.3V, GND→GND, SDA→GPIO21, SCL→GPIO22</span>.</li>
            <li>Flash <span className="mono">esp32/stellaris_tsl2591.ino</span> with your Wi-Fi SSID and STELLARIS server IP.</li>
            <li>ESP32 posts JSON packets to <span className="mono">POST /api/sensors/readings</span> every 10–30s.</li>
          </ol>
          <pre
            className="mono"
            style={{
              fontSize: 11,
              padding: 10,
              borderRadius: 8,
              background: 'rgba(4, 8, 18, 0.85)',
              border: '1px solid var(--border-subtle)',
              overflowX: 'auto',
              color: '#7dd3fc',
            }}
          >
            {curlExample}
          </pre>
        </div>
      </div>

      {/* Devices Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title"><Cpu size={16} color="#38bdf8" /> Registered Devices ({devices.length})</div>
            <div className="card-subtitle">Live status is calculated strictly from recent real hardware heartbeats</div>
          </div>
        </div>

        {loading ? (
          <div className="skeleton" style={{ height: 64 }} />
        ) : devices.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Device ID</th>
                  <th>Name</th>
                  <th>Sensor</th>
                  <th>Status</th>
                  <th>Latest Lux</th>
                  <th>Last Communication</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {devices.map((d) => (
                  <tr key={d.device_id}>
                    <td className="mono"><strong>{d.device_id}</strong></td>
                    <td>
                      {editingId === d.device_id ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <input
                            className="input"
                            style={{ padding: '4px 8px', width: 150 }}
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                          />
                          <button className="btn btn-primary" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => handleRename(d.device_id)}>
                            Save
                          </button>
                          <button className="btn" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => setEditingId(null)}>
                            Cancel
                          </button>
                        </div>
                      ) : (
                        d.name
                      )}
                    </td>
                    <td>{d.sensor_type}</td>
                    <td>
                      <span className={`badge ${statusBadge(d.connection_status)}`}>{d.connection_status}</span>
                    </td>
                    <td className="mono">{d.latest_lux !== null ? `${d.latest_lux.toFixed(3)} lux` : '—'}</td>
                    <td className="mono">{d.last_seen_at ? formatTimestamp(d.last_seen_at) : 'Never'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={() => inspectDevice(d)} title="View details & logs">
                          <Eye size={13} /> Details
                        </button>
                        <button
                          className="btn"
                          style={{ padding: '4px 8px', fontSize: 11.5 }}
                          onClick={() => {
                            setEditingId(d.device_id);
                            setEditName(d.name);
                          }}
                          title="Rename device"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          className="btn btn-danger"
                          style={{ padding: '4px 8px', fontSize: 11.5 }}
                          onClick={() => setDeleteTarget(d)}
                          title="Remove device"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={Cpu}
            title="No ESP32 devices registered"
            description="Register your ESP32 + TSL2591 device above, or send a packet to /api/sensors/readings to auto-register it."
          />
        )}
      </div>

      {/* Selected Device Details & Status History */}
      {selectedDevice && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Device Health & Status History — {selectedDevice.name} ({selectedDevice.device_id})</div>
              <div className="card-subtitle">
                Location: {selectedDevice.location || 'Unassigned'} · Firmware: {selectedDevice.firmware_version || '—'}
              </div>
            </div>
            <button className="btn" onClick={() => setSelectedDevice(null)}>Close</button>
          </div>
          {logs.length > 0 ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Event</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="mono">{formatTimestamp(l.recorded_at)}</td>
                      <td><span className="badge badge-info">{l.status}</span></td>
                      <td>{l.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No status log transitions recorded yet.</div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Registered Device"
        message={`Remove '${deleteTarget?.name}' (${deleteTarget?.device_id}) and its associated sensor readings from STELLARIS?`}
        confirmLabel="Remove Device"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
