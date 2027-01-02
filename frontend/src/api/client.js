/**
 * STELLARIS REST API and WebSocket client.
 */

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const TOKEN_KEY = 'stellaris_auth_token';
const API_BASE = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

export function resolveApiUrl(path = '') {
  if (!path || /^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;
}

export function getWebSocketUrl(path = '/ws/live') {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (API_BASE) {
    const base = new URL(API_BASE, window.location.origin);
    base.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
    base.pathname = `${base.pathname.replace(/\/+$/, '')}${normalizedPath}`;
    base.search = '';
    base.hash = '';
    return base.toString();
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${normalizedPath}`;
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function request(url, options = {}, binary = false) {
  const token = getStoredToken();
  const headers = { ...(options.headers || {}) };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(resolveApiUrl(url), { credentials: 'include', ...options, headers });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      detail = Array.isArray(body.detail)
        ? body.detail.map(item => [item.loc?.slice(1).join('.'), item.msg].filter(Boolean).join(': ')).join('. ')
        : body.detail?.message || body.detail || body.message || detail;
    } catch {
      // ignore non-json body
    }
    throw Object.assign(new Error(detail), { status: res.status });
  }
  if (res.status === 204) return null;
  return binary ? res.blob() : res.json();
}

export async function downloadFile(url, filename) {
  const blob = await request(url, {}, true);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export const api = {
  viewingTime: (device, simulated, signal) =>
    request('/api/v1/best-viewing-time?' + new URLSearchParams({ device_id: device, simulated }), { method: 'POST', signal }),
  health: () => request('/api/health'),

  // Auth
  requestOtp: (email) =>
    request('/api/auth/request-otp', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ email }) }),
  verifyOtp: (email, code) =>
    request('/api/auth/verify-otp', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ email, code }) }),
  getMe: () => request('/api/auth/me'),
  logout: () => request('/api/auth/logout', { method: 'POST' }),

  getOverview: (target = 'Jupiter') =>
    request(`/api/overview?target_object=${encodeURIComponent(target)}`),

  predictQuality: (weather, signal) => request('/api/v1/predict', {
    method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(weather), signal,
  }),

  // Settings
  getSettings: () => request('/api/settings'),
  updateSettings: (payload) =>
    request('/api/settings', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(payload) }),

  // Sensors
  getLatestSensor: (deviceId = '', includeSimulated = false) => {
    const params = new URLSearchParams();
    if (deviceId) params.set('device_id', deviceId);
    if (includeSimulated) params.set('include_simulated', 'true');
    return request(`/api/sensors/latest?${params.toString()}`);
  },
  getSensorHistory: ({ deviceId = '', hours = 24, limit = 200, includeSimulated = false } = {}) => {
    const params = new URLSearchParams({
      hours: String(hours),
      limit: String(limit),
      include_simulated: String(includeSimulated),
    });
    if (deviceId) params.set('device_id', deviceId);
    return request(`/api/sensors/history?${params.toString()}`);
  },
  submitSensorReading: (payload) =>
    request('/api/sensors/readings', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(payload) }),
  triggerDemoSample: (deviceId = 'DEMO-TSL2591') =>
    request(`/api/sensors/demo/sample?device_id=${encodeURIComponent(deviceId)}`, { method: 'POST' }),

  // Air Quality
  getCurrentAqi: ({ refresh = false, city = '' } = {}) => {
    const params = new URLSearchParams();
    if (refresh) params.set('refresh', 'true');
    if (city) params.set('city', city);
    return request(`/api/air-quality/current?${params.toString()}`);
  },
  refreshAqi: (city = '') => {
    const q = city ? `?city=${encodeURIComponent(city)}` : '';
    return request(`/api/air-quality/refresh${q}`, { method: 'POST' });
  },
  submitManualAqi: (payload) =>
    request('/api/air-quality/manual', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(payload) }),
  getAqiHistory: (location = '', limit = 100) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (location) params.set('location', location);
    return request(`/api/air-quality/history?${params.toString()}`);
  },

  // Sky Analysis
  analyzeSkyImage: (formData) => request('/api/sky/analyze', { method: 'POST', body: formData }),
  getSkyHistory: (limit = 30, offset = 0, saved = false) =>
    request(`/api/sky/history?limit=${limit}&offset=${offset}&saved_only=${saved}`),
  deleteSky: ({ id, analyzed_at }) => request(`/api/sky/${id}?analyzed_at=${encodeURIComponent(analyzed_at)}`, { method: 'DELETE' }),
  toggleSaveSky: (id, saved) =>
    request(`/api/sky/${id}/save?saved=${saved}`, { method: 'PATCH' }),

  // Astronomy
  getAstronomyConditions: (paramsObj = {}) => {
    const params = new URLSearchParams();
    Object.entries(paramsObj).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
    });
    return request(`/api/astronomy/conditions?${params.toString()}`);
  },

  // Observations
  planObservation: (payload) =>
    request('/api/observations/plan', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(payload) }),
  getObservationHistory: (limit = 30) => request(`/api/observations/history?limit=${limit}`),

  // History & Reports
  getHistoricalAll: (paramsObj = {}) => {
    const params = new URLSearchParams();
    Object.entries(paramsObj).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
    });
    return request(`/api/history/all?${params.toString()}`);
  },
  getReportPreview: (paramsObj = {}) => {
    const params = new URLSearchParams();
    Object.entries(paramsObj).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
    });
    return request(`/api/reports/preview?${params.toString()}`);
  },

  // Devices
  getDevices: () => request('/api/devices'),
  createDevice: (payload) =>
    request('/api/devices', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(payload) }),
  updateDevice: (deviceId, payload) =>
    request(`/api/devices/${encodeURIComponent(deviceId)}`, {
      method: 'PATCH',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  deleteDevice: (deviceId) =>
    request(`/api/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' }),
  getDeviceLogs: (deviceId) =>
    request(`/api/devices/${encodeURIComponent(deviceId)}/logs`),
};

export function createLiveSocket(onMessage, onStatusChange) {
  const url = getWebSocketUrl('/ws/live');
  let ws;
  let closedByApp = false;

  const connect = () => {
    try {
      ws = new WebSocket(url);
      ws.onopen = () => onStatusChange?.('connected');
      ws.onclose = () => {
        onStatusChange?.('disconnected');
        if (!closedByApp) {
          setTimeout(connect, 4000);
        }
      };
      ws.onerror = () => onStatusChange?.('error');
      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          onMessage?.(parsed);
        } catch {
          // ignore malformed messages
        }
      };
    } catch {
      onStatusChange?.('disconnected');
    }
  };

  connect();
  return () => {
    closedByApp = true;
    ws?.close();
  };
}
