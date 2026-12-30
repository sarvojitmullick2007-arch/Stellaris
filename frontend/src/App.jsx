import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import './landing.css';
import StarfieldBg from './components/StarfieldBg';
import StarCursor from './components/StarCursor';
import CommandPalette from './components/CommandPalette';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import ToastContainer from './components/ToastContainer';

import LandingPage from './pages/LandingPage';
import AuthScreen from './pages/AuthScreen';

import Overview from './pages/Overview';
import LiveMonitoring from './pages/LiveMonitoring';
import SkyAnalysis from './pages/SkyAnalysis';
import AirQuality from './pages/AirQuality';
import AstronomyExplorer from './pages/AstronomyExplorer';
import ObservationPlanner from './pages/ObservationPlanner';
import HistoricalData from './pages/HistoricalData';
import Reports from './pages/Reports';
import DeviceManagement from './pages/DeviceManagement';
import Settings from './pages/Settings';
import About from './pages/About';

const mobile = window.matchMedia('(max-width: 820px)');
const subscribe = (update) => {
  mobile.addEventListener('change', update);
  return () => mobile.removeEventListener('change', update);
};
const preference = 'stellaris.sidebarCollapsed';

function Shell() {
  const { view, setView, authChecked, handleAuthenticated, activePage, settings } = useApp();
  const isMobile = useSyncExternalStore(subscribe, () => mobile.matches);
  const [collapsed, setCollapsed] = useState(() => {
    const compact = window.matchMedia('(max-width: 1180px)').matches;
    try {
      const saved = localStorage.getItem(preference);
      return saved === null ? compact : saved === 'true';
    } catch {
      return compact;
    }
  });
  const [paused, setPaused] = useState(false);
  const [overlay, setOverlay] = useState(null);
  const close = () => setOverlay(null);
  const toggle = () => {
    if (isMobile) return setOverlay('menu');
    setCollapsed(!collapsed);
    try {
      localStorage.setItem(preference, String(!collapsed));
    } catch {
      // Storage may be disabled in private browsing.
    }
  };

  useEffect(() => {
    const shortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (!event.repeat) setOverlay((open) => open === 'commands' ? null : 'commands');
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  useEffect(() => {
    if (!isMobile) setOverlay((open) => open === 'menu' ? null : open);
  }, [isMobile]);

  if (!authChecked) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: '#020308',
          display: 'grid',
          placeItems: 'center',
          color: 'rgba(203, 213, 225, 0.72)',
          fontFamily: "'Sora', sans-serif",
          letterSpacing: '0.28em',
          fontSize: 13,
        }}
      >
        STELLARIS
      </div>
    );
  }

  if (view === 'landing') {
    return (
      <LandingPage
        onGetStarted={() => {
          setView('auth');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    );
  }

  if (view === 'auth') {
    return (
      <AuthScreen
        onBack={() => {
          setView('landing');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const siteKey = settings && [settings.latitude, settings.longitude, settings.timezone, settings.location_name, settings.elevation_m].join('|');
  const renderPage = () => {
    switch (activePage) {
      case 'overview':
        return <Overview />;
      case 'live':
        return <LiveMonitoring />;
      case 'sky':
        return <SkyAnalysis />;
      case 'aqi':
        return <AirQuality />;
      case 'astronomy':
        return <AstronomyExplorer key={siteKey} />;
      case 'planner':
        return <ObservationPlanner key={siteKey} />;
      case 'history':
        return <HistoricalData />;
      case 'reports':
        return <Reports key={siteKey} />;
      case 'devices':
        return <DeviceManagement />;
      case 'settings':
        return <Settings />;
      case 'about':
        return <About />;
      default:
        return <Overview />;
    }
  };

  return (
    <div className="app-shell view-fade" data-paused={paused}>
      <div className="nebula-layer" aria-hidden="true" />
      <StarfieldBg paused={paused} />
      {!isMobile && <Sidebar collapsed={collapsed} />}
      {isMobile && overlay === 'menu' && <Sidebar onClose={close} />}
      {overlay === 'commands' && <CommandPalette onClose={close} onToggle={toggle}
        paused={paused} onToggleStars={() => setPaused(!paused)} />}
      <div className="main-column">
        <Topbar mobile={isMobile} collapsed={collapsed} onToggle={toggle}
          onSearch={() => setOverlay('commands')} />
        <main key={activePage} className="page-content">
          {renderPage()}
        </main>
      </div>
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <StarCursor />
      <Shell />
    </AppProvider>
  );
}
