
import React, { useState, useEffect, FC } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import Header from './components/Header/Header';
import HomePage from './pages/HomePage/HomePage';
import BatchPage from './pages/BatchPage/BatchPage';
import BatchRemoveObjectPage from './pages/BatchRemoveObjectPage/BatchRemoveObjectPage';
import MainEditorPage from './pages/MainEditorPage/MainEditorPage';
import FeaturesPage from './pages/FeaturesPage/FeaturesPage';
import FeatureDetailPage from './pages/FeatureDetailPage/FeatureDetailPage';
import SettingsModal from './components/SettingsModal/SettingsModal';
import PricingPage from './pages/PricingPage/PricingPage';

/**
 * App is the root component that manages global state (theme, settings modal)
 * and lays out the routing context using react-router-dom.
 */
const App: FC = () => {
  // Navigation hook to programmatically change routes
  const navigate = useNavigate();
  // Location hook to get the current route for highlighting links
  const location = useLocation();

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Initialize theme from local storage or system preference
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const savedTheme = localStorage.getItem('product_canvas_theme');
    if (savedTheme === 'dark' || savedTheme === 'light') return savedTheme;
    // Fallback to system preference if no previously saved theme exists
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  /**
   * Apply theme to the document HTML element as a data attribute,
   * enabling CSS variables based on the active theme setting.
   */
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('product_canvas_theme', theme);
  }, [theme]);

  /**
   * Toggles between 'light' and 'dark' themes.
   */
  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  /**
   * Handles scroll to section functionality if a hash exists in the path (e.g. /#features)
   * It also scrolls to top on regular page navigations.
   */
  useEffect(() => {
    // If the path contains a hash representing a DOM element ID, we scroll to it
    if (location.hash) {
      const id = location.hash.replace('#', '');
      const element = document.getElementById(id);
      if (element) {
        setTimeout(() => element.scrollIntoView({ behavior: 'smooth' }), 100);
      }
    } else {
      // Scroll to the top of the page when navigating to a new root route
      window.scrollTo(0, 0);
    }
  }, [location]);

  return (
    <div className="app-container">
      {/* Header component acts as Global App Bar, containing Navigation & Theme Toggle */}
      <Header
        theme={theme}
        toggleTheme={toggleTheme}
        currentRoute={location.pathname}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {/* Defines rendering behavior based on browser path via React Router */}
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/editor" element={<Navigate to="/main-editor" replace />} />
        <Route path="/main-editor" element={<MainEditorPage />} />
        <Route path="/batch" element={<BatchPage />} />
        <Route path="/batch-remove" element={<BatchRemoveObjectPage />} />
        <Route path="/features" element={<FeaturesPage />} />
        <Route path="/features/:featureId" element={<FeatureDetailPage />} />
        <Route path="/pricing" element={<PricingPage />} />
      </Routes>

      {/* Modal for viewing application-wide settings; it overlays current layout */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        theme={theme}
        toggleTheme={toggleTheme}
      />
    </div>
  );
};

export default App;
