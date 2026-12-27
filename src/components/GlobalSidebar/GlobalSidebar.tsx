import React, { FC, useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Sparkles,
  Wand2,
  Layers,
  Eraser,
  BookOpen,
  Moon,
  Sun,
  LayoutGrid
} from 'lucide-react';
import './GlobalSidebar.css';

const GlobalSidebar: FC = () => {
  const location = useLocation();
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (document.documentElement.getAttribute('data-theme') as 'light' | 'dark') || 'light';
  });

  useEffect(() => {
    const observer = new MutationObserver(() => {
      const currentTheme = (document.documentElement.getAttribute('data-theme') as 'light' | 'dark') || 'light';
      setTheme(currentTheme);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
    localStorage.setItem('product_canvas_theme', nextTheme);
  };

  const navItems = [
    {
      to: '/',
      label: 'Home Dashboard',
      icon: <LayoutGrid size={20} />,
      isActive: location.pathname === '/',
    },
    {
      to: '/main-editor',
      label: 'Single Studio Editor',
      icon: <Wand2 size={20} />,
      isActive: location.pathname === '/main-editor',
    },
    {
      to: '/batch',
      label: 'Batch Background Studio',
      icon: <Layers size={20} />,
      isActive: location.pathname === '/batch',
    },
    {
      to: '/batch-remove',
      label: 'Batch Object Eraser',
      icon: <Eraser size={20} />,
      isActive: location.pathname === '/batch-remove',
    },
    {
      to: '/features',
      label: 'Feature Showcase & Guides',
      icon: <BookOpen size={20} />,
      isActive: location.pathname.startsWith('/features'),
    },
  ];

  return (
    <aside className="global-sidebar" aria-label="Global Workspace Navigation">
      <div className="global-sidebar-top">
        <Link to="/" className="global-sidebar-logo" title="Product Canvas AI">
          <Sparkles size={22} />
        </Link>
        <div className="global-sidebar-divider" />
        <nav className="global-sidebar-nav">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`global-nav-item ${item.isActive ? 'active' : ''}`}
              aria-label={item.label}
            >
              {item.icon}
              <span className="global-nav-tooltip">{item.label}</span>
            </Link>
          ))}
        </nav>
      </div>

      <div className="global-sidebar-bottom">
        <button
          className="global-nav-item"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
        >
          {theme === 'light' ? <Moon size={19} /> : <Sun size={19} />}
          <span className="global-nav-tooltip">Toggle {theme === 'light' ? 'Dark' : 'Light'} Mode</span>
        </button>

        <div className="global-user-avatar" role="img" aria-label="Creator Profile" title="Creator Profile">
          C
        </div>
      </div>
    </aside>
  );
};

export default GlobalSidebar;
