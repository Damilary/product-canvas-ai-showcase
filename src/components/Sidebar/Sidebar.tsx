import React, { FC, useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import * as db from '../../utils/db';
import './Sidebar.css';

interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenSettings: () => void;
  onOpenFaq: () => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
}

const Sidebar: FC<SidebarProps> = ({
  isCollapsed,
  onToggleCollapse,
  onOpenSettings,
  onOpenFaq,
  theme,
  toggleTheme,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [recentBatches, setRecentBatches] = useState<any[]>([]);

  // Dynamic user profile settings (SaaS ready)
  const [userName, setUserName] = useState(() => localStorage.getItem('pca_user_name') || 'Creator');
  const [brandName, setBrandName] = useState(() => localStorage.getItem('pca_brand_name') || 'My Studio');

  useEffect(() => {
    const handleProfileUpdate = () => {
      setUserName(localStorage.getItem('pca_user_name') || 'Creator');
      setBrandName(localStorage.getItem('pca_brand_name') || 'My Studio');
    };
    window.addEventListener('user-profile-updated', handleProfileUpdate);
    return () => window.removeEventListener('user-profile-updated', handleProfileUpdate);
  }, []);

  // Function to load recent batch history from IndexedDB
  const loadHistory = async () => {
    try {
      const history = await db.getBatchHistory();
      setRecentBatches(history.slice(0, 6)); // Display top 6 recent items
    } catch (e) {
      console.error('Failed to load batch history in sidebar:', e);
    }
  };

  useEffect(() => {
    loadHistory();
    // Listen for custom batch archiving events to auto-refresh the sidebar list
    window.addEventListener('batch-archived', loadHistory);
    return () => window.removeEventListener('batch-archived', loadHistory);
  }, []);

  const handleNewProject = () => {
    // Clear current editor session and route to the canonical editor
    db.clearSession().then(() => {
      navigate('/main-editor');
    });
  };

  const isActive = (path: string) => location.pathname === path;

  return (
    <aside className={`app-sidebar ${isCollapsed ? 'collapsed' : ''}`}>
      {/* Top Brand & Collapse Trigger */}
      <div className="sidebar-header">
        {!isCollapsed && (
          <Link to="/" className="sidebar-brand">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 2L2 7L12 12L22 7L12 2Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M2 17L12 22L22 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M2 12L12 17L22 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <span>Product Canvas AI</span>
          </Link>
        )}
        <button
          className="sidebar-toggle"
          onClick={onToggleCollapse}
          title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="3" y1="12" x2="21" y2="12"></line>
            <line x1="3" y1="6" x2="21" y2="6"></line>
            <line x1="3" y1="18" x2="21" y2="18"></line>
          </svg>
        </button>
      </div>

      {/* New Project / Action Button */}
      <div className="new-project-container">
        <button
          className="btn-new-project"
          onClick={handleNewProject}
          title="Start a new canvas project"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19"></line>
            <line x1="5" y1="12" x2="19" y2="12"></line>
          </svg>
          {!isCollapsed && <span>New project</span>}
        </button>
      </div>

      {/* Navigation Group */}
      <nav className="sidebar-nav">
        <Link
          to="/main-editor"
          className={`sidebar-nav-item ${isActive('/main-editor') ? 'active' : ''}`}
          title="Single Image Canvas Editor"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 19l7-7 3 3-10 10-3-3z"></path>
            <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"></path>
            <path d="M2 2l7.586 7.586"></path>
            <circle cx="11" cy="11" r="2"></circle>
          </svg>
          {!isCollapsed && <span>Editor Canvas</span>}
        </Link>

        <Link
          to="/batch"
          className={`sidebar-nav-item ${isActive('/batch') ? 'active' : ''}`}
          title="Batch AI Content Generator"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="2" width="20" height="8" rx="2" ry="2"></rect>
            <rect x="2" y="14" width="20" height="8" rx="2" ry="2"></rect>
            <line x1="6" y1="6" x2="6.01" y2="6"></line>
            <line x1="6" y1="18" x2="6.01" y2="18"></line>
          </svg>
          {!isCollapsed && <span>Batch AI</span>}
        </Link>

        <Link
          to="/features"
          className={`sidebar-nav-item ${isActive('/features') ? 'active' : ''}`}
          title="Application Features & User Guides"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
          </svg>
          {!isCollapsed && <span>Features & Guides</span>}
        </Link>
      </nav>

      {/* Recents / History Panel */}
      {!isCollapsed && recentBatches.length > 0 && (
        <div className="sidebar-section recents-section">
          <div className="section-title">Recent Batches</div>
          <div className="recents-list">
            {recentBatches.map((item) => (
              <button
                key={item.id}
                className="recent-item-btn"
                onClick={() => navigate(`/batch?load=${item.id}`)}
                title={`Load ${item.name}`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                </svg>
                <span className="recent-item-name">{item.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Sidebar Footer & Actions */}
      <div className="sidebar-footer">
        {/* Quick Help Shortcut */}
        <button
          className="sidebar-footer-item"
          onClick={onOpenFaq}
          title="Faq & Support Help"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
            <line x1="12" y1="17" x2="12.01" y2="17"></line>
          </svg>
          {!isCollapsed && <span>FAQ & Support</span>}
        </button>

        {/* Global Modal Settings */}
        <button
          className="sidebar-footer-item"
          onClick={onOpenSettings}
          title="Preferences & Settings"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
          {!isCollapsed && <span>Settings</span>}
        </button>

        {/* Global Light/Dark Theme Switcher */}
        <button
          className="sidebar-footer-item theme-switch-btn"
          onClick={toggleTheme}
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
        >
          {theme === 'light' ? (
            <>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
              </svg>
              {!isCollapsed && <span>Dark theme</span>}
            </>
          ) : (
            <>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="5"></circle>
                <line x1="12" y1="1" x2="12" y2="3"></line>
                <line x1="12" y1="21" x2="12" y2="23"></line>
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
                <line x1="1" y1="12" x2="3" y2="12"></line>
                <line x1="21" y1="12" x2="23" y2="12"></line>
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
              </svg>
              {!isCollapsed && <span>Light theme</span>}
            </>
          )}
        </button>

        {/* User profile card dynamically rendered for public SaaS subscriber onboarding */}
        {!isCollapsed ? (
          <div className="sidebar-profile-card">
            <div className="profile-avatar">
              {userName.charAt(0).toUpperCase() || 'C'}
            </div>
            <div className="profile-info">
              <span className="profile-name">{userName}</span>
              <span className="profile-email">
                {`${userName.toLowerCase().replace(/\s+/g, '')}@${brandName.toLowerCase().replace(/\s+/g, '') || 'studio'}.com`}
              </span>
            </div>
          </div>
        ) : (
          <div
            className="sidebar-profile-avatar-only"
            title={`${userName} • ${brandName}`}
          >
            {userName.charAt(0).toUpperCase() || 'C'}
          </div>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;
