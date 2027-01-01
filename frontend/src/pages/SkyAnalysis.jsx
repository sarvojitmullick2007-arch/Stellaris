import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Columns, Info, SlidersHorizontal, Sparkles, Trash2, UploadCloud } from 'lucide-react';
import { api, resolveApiUrl } from '../api/client';
import { useApp } from '../context/AppContext';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';

export default function SkyAnalysis() {
  const { settings, formatTimestamp, notify } = useApp();
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [saveToHistory, setSaveToHistory] = useState(true);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [compareMode, setCompareMode] = useState('split'); // 'split' | 'slider'
  const [sliderPct, setSliderPct] = useState(50);
  const [nightSky, setNightSky] = useState(false);
  const [pending, setPending] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const inputRef = useRef(null);

  const loadHistory = useCallback(async () => {
    try {
      const res = await api.getSkyHistory(20, offset, !showAll);
      setHistory(res.items);
      setTotal(res.total);
      if (!res.items.length && offset) setOffset(Math.max(0, offset - 20));
    } catch (err) {
      notify(err.message || 'Cannot load the archive.', 'error');
    }
  }, [notify, offset, showAll]);

  useEffect(() => { loadHistory(); }, [loadHistory]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  async function removeImage() {
    if (!pending || deleting) return;
    setDeleting(true);
    try {
      const deleted = await api.deleteSky(pending);
      if (deleted.cleanup_pending) notify('Record removed. Some files still need storage cleanup.', 'warning');
      else notify('Image analysis deleted.', 'success');
    } catch (err) {
      notify(err.message, 'error');
      if (err.status !== 404 && err.status !== 409) return;
    } finally {
      setDeleting(false);
      setPending(null);
    }
    if (result?.id === pending.id) clearSelection();
    setHistory(rows => rows.filter(row => row.id !== pending.id));
    await loadHistory();
  }

  const selectFile = (f) => {
    if (!f || uploading) return;
    if (!f.size || f.size > 15 * 1024 * 1024) {
      notify('Select a nonempty image up to 15 MB.', 'error');
      return;
    }
    const validExt = /\.(jpe?g|png|webp)$/i.test(f.name);
    if (!validExt) {
      notify('Unsupported file format. Please choose JPG, JPEG, PNG, or WebP.', 'error');
      return;
    }
    setResult(null);
    setNightSky(false);
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
  };

  const clearSelection = () => {
    setResult(null);
    setNightSky(false);
    setFile(null);
    setPreviewUrl('');
    setNotes('');
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleAnalyze = async () => {
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('night_sky', String(nightSky));
      if (settings?.location_name) formData.append('location', settings.location_name);
      if (notes.trim()) formData.append('notes', notes.trim());
      formData.append('save_to_history', String(saveToHistory));

      const res = await api.analyzeSkyImage(formData);
      setResult(res);
      if (offset) setOffset(0);
      else await loadHistory();
      notify('OpenCV astrophotography analysis complete.', 'success');
    } catch (err) {
      notify(err.message || 'Image analysis failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="notice-banner">
        <Info size={16} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Use an unobstructed night-sky photograph.</strong> Screenshots, buildings, twilight and
          glare can trigger the bright pixel mask. The mask cannot validate clouds or identify stars.
          Unsuitable frames show no percentage. Maximum 15 MB and 24 megapixels.
        </div>
      </div>

      {/* Primary Darkroom Workspace */}
      <div className="grid-2">
        {/* Upload & Exposure Preview */}
        <div className="card card-luminous-cyan">
          <div className="card-header">
            <div>
              <div className="card-title">
                <UploadCloud size={17} color="#38bdf8" /> Night-Sky Exposure Upload
              </div>
              <div className="card-subtitle">JPG, JPEG, PNG, WebP · Resized & analyzed via OpenCV</div>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              selectFile(e.dataTransfer.files?.[0]);
            }}
            onClick={() => !uploading && inputRef.current?.click()}
            style={{
              border: `1.5px dashed ${dragActive ? '#38bdf8' : 'rgba(96, 165, 250, 0.36)'}`,
              background: dragActive
                ? 'radial-gradient(circle, rgba(56, 189, 248, 0.14), rgba(4, 8, 20, 0.9))'
                : 'radial-gradient(circle at 50% 40%, rgba(17, 29, 60, 0.45), rgba(3, 6, 15, 0.85))',
              borderRadius: 11,
              padding: 26,
              textAlign: 'center',
              cursor: 'pointer',
              transition: 'all 0.18s ease',
            }}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              style={{ display: 'none' }}
              onChange={(e) => selectFile(e.target.files?.[0])}
            />
            {previewUrl ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                <img
                  src={previewUrl}
                  alt="Selected sky preview"
                  style={{
                    maxHeight: 240,
                    maxWidth: '100%',
                    borderRadius: 8,
                    objectFit: 'contain',
                    border: '1px solid rgba(56, 189, 248, 0.3)',
                  }}
                />
                <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {file.name} ({(file.size / 1024).toFixed(1)} KB)
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 9, padding: '14px 0' }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 12,
                    display: 'grid',
                    placeItems: 'center',
                    background: 'rgba(56, 189, 248, 0.12)',
                    border: '1px solid rgba(56, 189, 248, 0.34)',
                    boxShadow: '0 0 24px rgba(56, 189, 248, 0.2)',
                  }}
                >
                  <Camera size={22} color="#38bdf8" />
                </div>
                <div className="font-display" style={{ fontWeight: 600, fontSize: 15 }}>
                  Drop a night-sky photograph into the darkroom
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>or click to browse local files</div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
            <div className="field">
              <label htmlFor="sky-notes">Exposure & Condition Notes (optional)</label>
              <input
                id="sky-notes"
                className="input"
                placeholder="e.g. Zenith shot, 4s exposure, ISO 1600, thin cirrus"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={saveToHistory}
                onChange={(e) => setSaveToHistory(e.target.checked)}
              />
              <span>Include in archive and reports (all analyses are stored until deleted)</span>
            </label>

            {file && <label style={{ fontSize: 12.5 }}>
              <input type="checkbox" checked={nightSky} disabled={uploading}
                onChange={e => setNightSky(e.target.checked)} /> This is a night-sky photo. Allow use in planning if suitable.
            </label>}

            {uploading && (
              <div style={{ fontSize: 12, color: 'var(--highlight-cyan)' }}>
                Running OpenCV luminance floor, RMS contrast, top-hat point, and cloud-mask pipeline...
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" onClick={handleAnalyze} disabled={!file || uploading}>
                <Sparkles size={15} /> {uploading ? 'Processing...' : 'Analyze Image'}
              </button>
              <button className="btn" onClick={() => inputRef.current?.click()} disabled={uploading}>
                Browse Files
              </button>
              {file && (
                <button className="btn btn-danger" onClick={clearSelection} disabled={uploading}>
                  <Trash2 size={14} /> Clear
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Image Quality & Cloud Metrics */}
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">OpenCV Photometric Diagnostics</div>
              <div className="card-subtitle">
                {result ? `Processed ${formatTimestamp(result.analyzed_at)}` : 'Upload and analyze an exposure to inspect metrics'}
              </div>
            </div>
            {result && (
              <span className="badge badge-success">
                <CheckCircle2 size={12} /> {result.analysis_status}
              </span>
            )}
          </div>

          {result ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="grid-2" style={{ gap: 12 }}>
                <div style={{ padding: 14, borderRadius: 9, background: 'rgba(56, 189, 248, 0.06)', border: '1px solid rgba(56, 189, 248, 0.24)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Bright mask (unverified)</div>
                  <div className="font-display" style={{ fontSize: 28, fontWeight: 700, color: '#7dd3fc' }}>
                    {result.estimated_cloud_cover_pct !== null ? `${result.estimated_cloud_cover_pct.toFixed(1)}%` : 'N/A'}
                  </div>
                </div>
                <div style={{ padding: 14, borderRadius: 9, background: 'rgba(139, 92, 246, 0.06)', border: '1px solid rgba(139, 92, 246, 0.24)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Mean Frame Brightness</div>
                  <div className="font-display" style={{ fontSize: 28, fontWeight: 700 }}>
                    {result.brightness_pct.toFixed(1)}%
                  </div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {result.mean_brightness.toFixed(1)} / 255 ADU
                  </div>
                </div>
                <div style={{ padding: 12, borderRadius: 9, background: 'rgba(255,255,255,0.025)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>RMS Contrast</div>
                  <div className="font-display mono" style={{ fontSize: 20, fontWeight: 600 }}>{result.rms_contrast.toFixed(2)}</div>
                </div>
                <div style={{ padding: 12, borderRadius: 9, background: 'rgba(255,255,255,0.025)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Bright Point Candidates</div>
                  <div className="font-display mono" style={{ fontSize: 20, fontWeight: 600 }}>{result.bright_point_candidates}</div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Uncalibrated local peaks</div>
                </div>
              </div>

              <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: 10, borderRadius: 8, background: 'rgba(4,8,20,0.6)', border: '1px solid var(--border-subtle)' }}>
                <strong>Pipeline:</strong> {result.cloud_method} · Frame {result.image_width}×{result.image_height}px ·
                Laplacian Sharpness <span className="mono">{result.laplacian_sharpness.toFixed(1)}</span>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={Camera}
              title="No active sky exposure analyzed"
              description="Select a night-sky photo on the left and click Analyze Image to generate photometric metrics and cloud-mask overlays."
            />
          )}
        </div>
      </div>

      {/* Large Astrophotography Comparison Stage */}
      {result && (
        <div className="card card-luminous-violet">
          <div className="card-header">
            <div>
              <div className="card-title">Visual Inspection — Original vs. OpenCV Diagnostic Overlay</div>
              <div className="card-subtitle">
                Cyan-amber contours mark diffuse cloud-like patches; rings mark top-hat bright-point candidates.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className={`btn ${compareMode === 'split' ? 'btn-primary' : ''}`}
                style={{ padding: '5px 11px', fontSize: 12 }}
                onClick={() => setCompareMode('split')}
              >
                <Columns size={13} /> Side-by-Side
              </button>
              <button
                className={`btn ${compareMode === 'slider' ? 'btn-primary' : ''}`}
                style={{ padding: '5px 11px', fontSize: 12 }}
                onClick={() => setCompareMode('slider')}
              >
                <SlidersHorizontal size={13} /> Wipe Slider
              </button>
            </div>
          </div>

          {compareMode === 'split' ? (
            <div className="grid-2">
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>Original Frame</div>
                <img
                  src={resolveApiUrl(result.original_url)}
                  alt="Original sky upload"
                  style={{ width: '100%', maxHeight: 460, objectFit: 'contain', borderRadius: 9, background: '#02050c', border: '1px solid var(--border-subtle)' }}
                />
              </div>
              <div>
                <div style={{ fontSize: 12, color: '#7dd3fc', marginBottom: 6 }}>Processed OpenCV Overlay</div>
                <img
                  src={resolveApiUrl(result.processed_url)}
                  alt="Processed sky analysis"
                  style={{ width: '100%', maxHeight: 460, objectFit: 'contain', borderRadius: 9, background: '#02050c', border: '1px solid rgba(56, 189, 248, 0.32)' }}
                />
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ position: 'relative', maxWidth: 880, margin: '0 auto', width: '100%', borderRadius: 10, overflow: 'hidden', background: '#02050c', border: '1px solid rgba(56, 189, 248, 0.3)' }}>
                <img
                  src={resolveApiUrl(result.processed_url)}
                  alt="Processed overlay"
                  style={{ width: '100%', maxHeight: 480, objectFit: 'contain', display: 'block' }}
                />
                <img
                  src={resolveApiUrl(result.original_url)}
                  alt="Original frame"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    clipPath: `inset(0 ${100 - sliderPct}% 0 0)`,
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: `${sliderPct}%`,
                    width: 2,
                    background: '#38bdf8',
                    boxShadow: '0 0 12px #38bdf8',
                    pointerEvents: 'none',
                  }}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, maxWidth: 520, margin: '0 auto', width: '100%' }}>
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Original</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={sliderPct}
                  onChange={(e) => setSliderPct(Number(e.target.value))}
                  style={{ flex: 1 }}
                  aria-label="Original vs Processed wipe slider"
                />
                <span style={{ fontSize: 11.5, color: '#7dd3fc' }}>OpenCV Overlay</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Archived Sky Exposures */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">{showAll ? 'All exposures' : 'Archived Sky Exposures'} ({total})</div>
            <div className="card-subtitle">Click Inspect on any exposure to load it into the comparison stage</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <label><input type="checkbox" checked={showAll} onChange={e => {
            setOffset(0); setShowAll(e.target.checked);
          }} /> Include unarchived</label>
          {offset > 0 && <button className="btn" onClick={() => setOffset(offset - 20)}>Previous</button>}
          {offset + history.length < total && <button className="btn" onClick={() => setOffset(offset + 20)}>Next</button>}
        </div>
        <ConfirmDialog open={!!pending} title="Permanently delete image?"
          message={`Delete ${pending?.filename}, its analysis and any unshared files? This cannot be undone.`}
          confirmLabel={deleting ? 'Deleting…' : 'Delete'} onConfirm={removeImage}
          onCancel={() => { if (!deleting) setPending(null); }} />
        {history.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Frame</th>
                  <th>Filename</th>
                  <th>Brightness</th>
                  <th>Contrast</th>
                  <th>Bright mask</th>
                  <th>Bright Pts</th>
                  <th>Analyzed At</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <img
                        src={resolveApiUrl(item.processed_url)}
                        alt={item.filename}
                        style={{ width: 58, height: 42, objectFit: 'cover', borderRadius: 6, border: '1px solid rgba(56,189,248,0.25)' }}
                      />
                    </td>
                    <td>{item.filename}</td>
                    <td className="mono">{item.brightness_pct.toFixed(1)}%</td>
                    <td className="mono">{item.rms_contrast.toFixed(1)}</td>
                    <td className="mono">
                      {item.estimated_cloud_cover_pct !== null ? `${item.estimated_cloud_cover_pct.toFixed(1)}%` : 'N/A'}
                    </td>
                    <td className="mono">{item.bright_point_candidates}</td>
                    <td className="mono">{formatTimestamp(item.analyzed_at)}</td>
                    <td>
                      <button className="btn" style={{ padding: '4px 10px', fontSize: 11.5 }} disabled={uploading} onClick={() => { clearSelection(); setResult(item); }}>
                        Inspect
                      </button>
                      <button className="btn btn-danger" disabled={uploading || deleting}
                        style={{ padding: '4px 10px', marginLeft: 6 }} onClick={() => setPending(item)}>
                        <Trash2 size={14} /> Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No saved sky exposures" description="Analyzed photographs will appear in your observatory archive." />
        )}
      </div>
    </div>
  );
}
