import React, { useCallback, useEffect, useState } from 'react';
import { Download, History as HistoryIcon, RefreshCw } from 'lucide-react';
import { api, downloadFile } from '../api/client';
import { useApp } from '../context/AppContext';
import { InteractiveLineChart } from '../components/Charts';
import EmptyState from '../components/EmptyState';

const DATA_TYPES = [
  { id: 'sensors', label: 'Ambient Light (Sensors)' },
  { id: 'air_quality', label: 'Air Quality & PM2.5' },
  { id: 'sky_images', label: 'Sky Image Analyses' },
  { id: 'astronomy', label: 'Astronomy Snapshots' },
  { id: 'observations', label: 'Observation Summaries' },
  { id: 'device_logs', label: 'Device Status History' },
];

export default function HistoricalData() {
  const { settings, formatTimestamp, notify } = useApp();
  const [dataType, setDataType] = useState('sensors');
  const [locationFilter, setLocationFilter] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [includeSim, setIncludeSim] = useState(false);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getHistoricalAll({
        data_type: dataType,
        location: locationFilter.trim(),
        start_time: startTime,
        end_time: endTime,
        include_simulated: includeSim,
        limit: 300,
      });
      setRecords(res.records || []);
    } catch (err) {
      setRecords([]);
      notify(err.message || 'Failed to load historical records', 'error');
    } finally {
      setLoading(false);
    }
  }, [dataType, locationFilter, startTime, endTime, includeSim, notify]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const exportCsvUrl = () => {
    const params = new URLSearchParams({
      data_type: dataType,
      include_simulated: String(includeSim),
    });
    if (locationFilter.trim()) params.set('location', locationFilter.trim());
    if (startTime) params.set('start_time', startTime);
    if (endTime) params.set('end_time', endTime);
    return `/api/history/export/csv?${params.toString()}`;
  };

  // Compute latest vs previous comparison where numeric metric exists
  const comparison = (() => {
    if (records.length < 2) return null;
    const latest = records[records.length - 1];
    const prev = records[records.length - 2];
    let metricKey = null;
    let unit = '';
    if (dataType === 'sensors') { metricKey = 'lux'; unit = ' lux'; }
    else if (dataType === 'air_quality') { metricKey = 'aqi'; unit = ' NAQI'; }
    else if (dataType === 'sky_images') { metricKey = 'estimated_cloud_cover_pct'; unit = '%'; }
    else if (dataType === 'astronomy') { metricKey = 'altitude_deg'; unit = '°'; }
    else if (dataType === 'observations') { metricKey = 'indicative_index'; unit = ''; }
    if (!metricKey || latest[metricKey] == null || prev[metricKey] == null) return null;
    const delta = Number(latest[metricKey]) - Number(prev[metricKey]);
    return {
      metricKey,
      latestVal: Number(latest[metricKey]),
      prevVal: Number(prev[metricKey]),
      delta,
      unit,
    };
  })();

  const chartSeries = (() => {
    if (dataType === 'sensors') return [{ key: 'lux', label: 'Lux', color: '#38bdf8' }];
    if (dataType === 'air_quality')
      return [
        { key: 'aqi', label: 'AQI', color: '#8b5cf6' },
        { key: 'pm25', label: 'PM2.5', color: '#38bdf8' },
      ];
    if (dataType === 'sky_images')
      return [
        { key: 'estimated_cloud_cover_pct', label: 'Bright mask %', color: '#38bdf8' },
        { key: 'brightness_pct', label: 'Brightness %', color: '#a78bfa' },
      ];
    if (dataType === 'astronomy') return [{ key: 'altitude_deg', label: 'Altitude (°)', color: '#38bdf8' }];
    if (dataType === 'observations') return [{ key: 'indicative_index', label: 'Indicative Index', color: '#38bdf8' }];
    return [];
  })();

  const columns = records.length > 0 ? Object.keys(records[0]) : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Filters */}
      <div className="card">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, alignItems: 'end' }}>
          <div className="field">
            <label htmlFor="hist-type">Data Category</label>
            <select id="hist-type" className="select" value={dataType} onChange={(e) => setDataType(e.target.value)}>
              {DATA_TYPES.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="hist-loc">Location Filter</label>
            <input
              id="hist-loc"
              className="input"
              placeholder="e.g. Bengaluru"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="hist-start">From ({settings?.timezone})</label>
            <input id="hist-start" className="input" type="datetime-local" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="hist-end">To ({settings?.timezone})</label>
            <input id="hist-end" className="input" type="datetime-local" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={loadHistory} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'spin' : ''} /> Apply
            </button>
            <button className="btn" onClick={() => downloadFile(exportCsvUrl(), 'stellaris_historicaldata.csv').catch(err => notify(err.message, 'error'))}>
              <Download size={14} /> Export CSV
            </button>
          </div>
        </div>

        {dataType === 'sensors' && (
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, marginTop: 12, cursor: 'pointer' }}>
            <input type="checkbox" checked={includeSim} onChange={(e) => setIncludeSim(e.target.checked)} />
            <span>Include simulated demo readings</span>
          </label>
        )}
      </div>

      {/* Latest vs Previous Comparison */}
      {comparison && (
        <div className="grid-3">
          <div className="card card-luminous-cyan">
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Latest Stored ({comparison.metricKey})</div>
            <div className="font-display mono" style={{ fontSize: 24, fontWeight: 700, marginTop: 4, color: '#7dd3fc' }}>
              {comparison.latestVal.toFixed(2)}{comparison.unit}
            </div>
          </div>
          <div className="card">
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Previous Stored</div>
            <div className="font-display mono" style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
              {comparison.prevVal.toFixed(2)}{comparison.unit}
            </div>
          </div>
          <div className="card card-luminous-violet">
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Delta (Latest − Previous)</div>
            <div
              className="font-display mono"
              style={{
                fontSize: 24,
                fontWeight: 700,
                marginTop: 4,
                color: comparison.delta >= 0 ? '#38bdf8' : '#c4b5fd',
              }}
            >
              {comparison.delta >= 0 ? '+' : ''}{comparison.delta.toFixed(2)}{comparison.unit}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Chart */}
      {chartSeries.length > 0 && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Historical Trend Chart</div>
              <div className="card-subtitle">Plotted directly from SQLite ({records.length} record(s))</div>
            </div>
          </div>
          <InteractiveLineChart
            data={records.map((r) => ({
              ...r,
              label: new Date(r.recorded_at).toLocaleString([], { timeZone: settings?.timezone, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
            }))}
            xKey="label"
            series={chartSeries}
            height={240}
          />
        </div>
      )}

      {/* Data Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Stored Records ({records.length})</div>
            <div className="card-subtitle">Category: {DATA_TYPES.find((t) => t.id === dataType)?.label}</div>
          </div>
        </div>
        {records.length > 0 ? (
          <div className="table-wrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
            <table>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...records].reverse().map((r, idx) => (
                  <tr key={r.id ?? idx}>
                    {columns.map((c) => (
                      <td key={c} className={c === 'recorded_at' || typeof r[c] === 'number' ? 'mono' : ''}>
                        {c === 'recorded_at'
                          ? formatTimestamp(r[c])
                          : typeof r[c] === 'boolean'
                            ? r[c] ? 'Yes' : 'No'
                            : r[c] ?? '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={HistoryIcon}
            title="No historical records match your filters"
            description="Submit ESP32 readings, refresh or log AQI, analyze a night-sky photo, or save an observation plan to populate SQLite history."
          />
        )}
      </div>
    </div>
  );
}
