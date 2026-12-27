import React, { FC, useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ModelTier } from '../../services/geminiService';
import './SubHeader.css';

interface SubHeaderProps {
  isSidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}

const SubHeader: FC<SubHeaderProps> = ({
  isSidebarCollapsed,
  onToggleSidebar,
}) => {
  const location = useLocation();
  const [pageTitle, setPageTitle] = useState('Workspace');
  const [pageIcon, setPageIcon] = useState<React.ReactNode | null>(null);

  useEffect(() => {
    const path = location.pathname;
    if (path === '/') {
      setPageTitle('AI Workspace');
      setPageIcon(
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
          <polyline points="9 22 9 12 15 12 15 22"></polyline>
        </svg>
      );
    } else if (path === '/main-editor') {
      setPageTitle('Editor Canvas');
      setPageIcon(
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 19l7-7 3 3-10 10-3-3z"></path>
          <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"></path>
          <path d="M2 2l7.586 7.586"></path>
        </svg>
      );
    } else if (path === '/batch') {
      setPageTitle('Batch AI processing');
      setPageIcon(
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="2" width="20" height="8" rx="2" ry="2"></rect>
          <rect x="2" y="14" width="20" height="8" rx="2" ry="2"></rect>
          <line x1="6" y1="6" x2="6.01" y2="6"></line>
          <line x1="6" y1="18" x2="6.01" y2="18"></line>
        </svg>
      );
    } else if (path === '/features') {
      setPageTitle('Product Guides');
      setPageIcon(
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
        </svg>
      );
    } else if (path.startsWith('/features/')) {
      setPageTitle('Guide Detail');
      setPageIcon(
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path>
        </svg>
      );
    } else {
      setPageTitle('Workspace');
      setPageIcon(null);
    }
  }, [location]);

  return (
    <header className="app-subheader">
      <div className="subheader-left">
        {isSidebarCollapsed && (
          <button
            className="sidebar-hamburger"
            onClick={onToggleSidebar}
            title="Expand sidebar navigation"
            aria-label="Expand sidebar navigation"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="12" x2="21" y2="12"></line>
              <line x1="3" y1="6" x2="21" y2="6"></line>
              <line x1="3" y1="18" x2="21" y2="18"></line>
            </svg>
          </button>
        )}
        <div className="subheader-title-container">
          {pageIcon && <span className="subheader-icon">{pageIcon}</span>}
          <h2 className="subheader-title">{pageTitle}</h2>
        </div>
      </div>

      <div className="subheader-right">
        {/* Model dropdown removed for co-location in workspace action bars */}
      </div>
    </header>
  );
};

export default SubHeader;
