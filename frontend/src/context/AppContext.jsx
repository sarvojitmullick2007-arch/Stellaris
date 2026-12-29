import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, createLiveSocket, setStoredToken } from '../api/client';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [view, setView] = useState('landing'); // 'landing' | 'auth' | 'dashboard'
  const [authUser, setAuthUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [activePage, setActivePage] = useState('overview');
  const [settings, setSettings] = useState(null);
  const [wsStatus, setWsStatus] = useState('connecting');
  const [espStatus, setEspStatus] = useState('awaiting_data');
  const [lastReadingAt, setLastReadingAt] = useState(null);
  const [lastSensorEvent, setLastSensorEvent] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [notifications, setNotifications] = useState([]);

  const notify = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setNotifications((prev) => [
      { id, message, type, time: new Date().toLocaleTimeString() },
      ...prev.slice(0, 14),
    ]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Restore authenticated session on boot
  useEffect(() => {
    let active = true;
    api.getMe()
      .then((res) => {
        if (!active) return;
        if (res?.authenticated && res.user) {
          setAuthUser(res.user);
          setView('dashboard');
        }
      })
      .catch(() => {
        if (!active) return;
        setAuthUser(null);
        setStoredToken('');
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAuthenticated = useCallback((token, user) => {
    setStoredToken(token);
    setAuthUser(user);
    setActivePage('overview');
    setView('dashboard');
    notify(`Welcome to STELLARIS, ${user.email}.`, 'success');
  }, [notify]);

  const handleSignOut = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // clear locally regardless
    }
    setStoredToken('');
    setAuthUser(null);
    setView('landing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const data = await api.getSettings();
      setSettings(data);
    } catch {
      // Backend may be starting up
    }
  }, []);

  const refreshConnectionBadge = useCallback(async () => {
    try {
      const sensor = await api.getLatestSensor('', false);
      setLastReadingAt(sensor.reading?.recorded_at || null);
      setEspStatus(sensor.connection_status || 'awaiting_data');
    } catch {
      setEspStatus('unavailable');
    }
  }, []);

  useEffect(() => {
    if (view !== 'dashboard') return undefined;
    loadSettings();
    refreshConnectionBadge();
    const timer = setInterval(refreshConnectionBadge, 15000);
    return () => clearInterval(timer);
  }, [view, loadSettings, refreshConnectionBadge]);

  useEffect(() => {
    if (view !== 'dashboard') return undefined;
    const cleanup = createLiveSocket(
      (msg) => {
        if (msg?.event === 'sensor_reading') {
          setLastSensorEvent(msg.data);
          if (msg.data && !msg.data.is_simulated) {
            setLastReadingAt(msg.data.recorded_at);
            setEspStatus(msg.data.sensor_status === 'error' ? 'error' : 'connected');
          }
        }
      },
      (status) => setWsStatus(status)
    );
    return cleanup;
  }, [view]);

  const formatTimestamp = useCallback(
    (iso) => {
      if (!iso) return '—';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso;
      const tz = settings?.timezone || undefined;
      const hour12 = settings?.time_format === '12h';
      try {
        return d.toLocaleString([], {
          timeZone: tz,
          year: 'numeric',
          month: 'short',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12,
        });
      } catch {
        return d.toLocaleString();
      }
    },
    [settings]
  );

  return (
    <AppContext.Provider
      value={{
        view,
        setView,
        authUser,
        authChecked,
        handleAuthenticated,
        handleSignOut,
        activePage,
        setActivePage,
        settings,
        setSettings,
        loadSettings,
        wsStatus,
        espStatus,
        lastReadingAt,
        refreshConnectionBadge,
        lastSensorEvent,
        toasts,
        dismissToast,
        notifications,
        clearNotifications: () => setNotifications([]),
        notify,
        formatTimestamp,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
