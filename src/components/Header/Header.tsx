import React, { FC, useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Wand2, Palette, Paintbrush } from 'lucide-react';
import './Header.css';

interface HeaderProps {
    theme?: 'light' | 'dark';
    toggleTheme?: () => void;
    currentRoute?: string;
    onOpenSettings: () => void;
}

const Header: FC<HeaderProps> = ({ theme, toggleTheme, currentRoute, onOpenSettings }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { user, userData, signInWithGoogle, signOut, isAuthenticating, authConfigured } = useAuth();
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    // Close dropdown when route changes or user clicks outside
    useEffect(() => {
        setIsDropdownOpen(false);
    }, [location.pathname]);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const isStudioActive =
        currentRoute === '/main-editor' ||
        currentRoute === '/batch' ||
        currentRoute === '/batch-remove';

    return (
        <header className="app-header">
            <div className="header-content">
                <Link to="/" className="logo" aria-label="Product Canvas AI Home">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                        <path d="M12 2L2 7L12 12L22 7L12 2Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M2 17L12 22L22 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M2 12L12 17L22 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                    <span>Product Canvas AI</span>
                </Link>

                <nav className="header-nav" aria-label="Primary Navigation">
                    <div
                        className={`nav-dropdown-container ${isDropdownOpen ? 'open' : ''}`}
                        ref={dropdownRef}
                        onMouseEnter={() => setIsDropdownOpen(true)}
                        onMouseLeave={() => setIsDropdownOpen(false)}
                    >
                        <button
                            type="button"
                            className={`nav-link dropdown-trigger ${isStudioActive ? 'active' : ''}`}
                            onClick={() => setIsDropdownOpen(prev => !prev)}
                            aria-expanded={isDropdownOpen}
                            aria-haspopup="true"
                        >
                            <span>Studios</span>
                            <svg className={`chevron-icon ${isDropdownOpen ? 'rotated' : ''}`} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="6 9 12 15 18 9"></polyline>
                            </svg>
                        </button>

                        <div className={`nav-dropdown-menu ${isDropdownOpen ? 'visible' : ''}`} role="menu">
                            <Link to="/main-editor" className={`dropdown-item ${currentRoute === '/main-editor' ? 'active' : ''}`} role="menuitem">
                                <span className="item-icon" aria-hidden="true"><Wand2 size={18} /></span>
                                <div className="item-details">
                                    <span className="item-title">Single Image Studio</span>
                                    <span className="item-desc">Precision multi-reference editor, masking & 4K upscaler</span>
                                </div>
                            </Link>
                            <Link to="/batch" className={`dropdown-item ${currentRoute === '/batch' ? 'active' : ''}`} role="menuitem">
                                <span className="item-icon" aria-hidden="true"><Palette size={18} /></span>
                                <div className="item-details">
                                    <span className="item-title">Batch Backgrounds</span>
                                    <span className="item-desc">Bulk transparent PNGs, library backgrounds & ZIP export</span>
                                </div>
                            </Link>
                            <Link to="/batch-remove" className={`dropdown-item ${currentRoute === '/batch-remove' ? 'active' : ''}`} role="menuitem">
                                <span className="item-icon" aria-hidden="true"><Paintbrush size={18} /></span>
                                <div className="item-details">
                                    <span className="item-title">Batch Object Eraser</span>
                                    <span className="item-desc">Interactive brush masks, prompts & parallel cleanup</span>
                                </div>
                            </Link>
                        </div>
                    </div>

                    <Link to="/features" className={`nav-link hide-mobile ${currentRoute?.startsWith('/features') ? 'active' : ''}`}>Features</Link>
                    <Link to="/pricing" className={`nav-link hide-mobile ${currentRoute === '/pricing' ? 'active' : ''}`}>Pricing</Link>

                    <div className="header-actions">
                        {theme && toggleTheme && (
                            <button
                                type="button"
                                className="theme-toggle-btn"
                                onClick={toggleTheme}
                                aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
                                title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
                            >
                                {theme === 'light' ? (
                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
                                ) : (
                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>
                                )}
                            </button>
                        )}
                        <button
                            type="button"
                            className="theme-toggle-btn"
                            onClick={onOpenSettings}
                            aria-label="User Preferences"
                            title="User Preferences"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
                        </button>

                        {user ? (
                            <div className="user-profile-menu">
                                <span className="token-badge" title="Available Tokens">{userData?.tokens ?? 0} tokens</span>
                                <button type="button" className="profile-button" onClick={() => void signOut()} aria-label="Sign out" title="Sign out">
                                    <img
                                        src={user.photoURL || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23e4e4e7'/%3E%3Ccircle cx='16' cy='12' r='5' fill='%2371717a'/%3E%3Cpath d='M8 26c0-4.4 3.6-8 8-8s8 3.6 8 8' fill='%2371717a'/%3E%3C/svg%3E"}
                                        alt={user.displayName || "User profile"}
                                        className="profile-img"
                                    />
                                </button>
                            </div>
                        ) : (
                            <button type="button" onClick={signInWithGoogle} disabled={!authConfigured || isAuthenticating} className="btn-signin">
                                {!authConfigured ? 'Sign-in not configured' : isAuthenticating ? 'Signing In...' : 'Sign In'}
                            </button>
                        )}
                    </div>
                </nav>
            </div>
        </header>
    );
};

export default Header;
