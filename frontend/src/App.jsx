import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import './landing.css';
import StarfieldBg from './components/StarfieldBg';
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

function Shell() {
  const { view, setView, authChecked, handleAuthenticated, activePage } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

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
        return <AstronomyExplorer />;
      case 'planner':
        return <ObservationPlanner />;
      case 'history':
        return <HistoricalData />;
      case 'reports':
        return <Reports />;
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
    <div className="app-shell view-fade">
      <div className="nebula-layer" aria-hidden="true" />
      <StarfieldBg />
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="main-column">
        <Topbar onOpenMobileMenu={() => setMobileOpen(true)} />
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
      <Shell />
    </AppProvider>
  );
}
