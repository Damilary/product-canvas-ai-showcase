import React, { FC, useEffect, useState } from 'react';
import * as FramerMotion from 'framer-motion';
const motion = (FramerMotion as any).motion;
import ToggleSwitch from '../ToggleSwitch/ToggleSwitch';
import './SettingsModal.css';

interface SettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    theme: 'light' | 'dark';
    toggleTheme: () => void;
}

const SettingsModal: FC<SettingsModalProps> = ({ isOpen, onClose, theme, toggleTheme }) => {
    const [permissionStatus, setPermissionStatus] = useState<NotificationPermission>('default');

    // Dynamic Subscriber Profile State (Real-time auto-saving for SaaS public readiness)
    const [userName, setUserName] = useState(() => localStorage.getItem('pca_user_name') || 'Creator');
    const [brandName, setBrandName] = useState(() => localStorage.getItem('pca_brand_name') || 'My Studio');

    // Sync profile state dynamically on change
    useEffect(() => {
        localStorage.setItem('pca_user_name', userName);
        localStorage.setItem('pca_brand_name', brandName);
        window.dispatchEvent(new CustomEvent('user-profile-updated'));
    }, [userName, brandName]);

    const checkPermission = () => {
        if ("Notification" in window) {
            setPermissionStatus(Notification.permission);
        }
    };

    useEffect(() => {
        if (isOpen) {
            checkPermission();
            const interval = setInterval(checkPermission, 1000);
            return () => clearInterval(interval);
        }
    }, [isOpen]);

    // Handle ESC key
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && isOpen) onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    const handleRequestPermission = async () => {
        if (!("Notification" in window)) return;
        const result = await Notification.requestPermission();
        setPermissionStatus(result);
    };

    const sendTestNotification = () => {
        if (permissionStatus === 'granted') {
            new Notification("Test Notification", {
                body: `Hey ${userName}, this is how Product Canvas AI will notify you!`,
                icon: '/favicon.ico'
            });
        }
    };

    if (!isOpen) return null;

    return (
        <motion.div
            className="modal-backdrop"
            onClick={onClose}
            style={{ zIndex: 3000 }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
        >
            <motion.div
                className="modal-content settings-modal"
                onClick={(e: React.MouseEvent) => e.stopPropagation()}
                initial={{ scale: 0.92, y: 15, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                exit={{ scale: 0.92, y: 15, opacity: 0 }}
                transition={{ type: 'spring', damping: 26, stiffness: 360 }}
            >
                <div className="settings-header">
                    <h2>
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
                        User Preferences
                    </h2>
                    <button className="modal-close-btn" onClick={onClose} style={{ position: 'static' }}>
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    </button>
                </div>

                <div className="settings-body">
                    {/* SaaS Profile & Studio Configurations */}
                    <div className="settings-section">
                        <h3>Profile & Workspace Brand</h3>
                        <div className="profile-settings-form">
                            <div className="profile-input-group">
                                <label htmlFor="settings-user-name">Your Display Name</label>
                                <input
                                    type="text"
                                    id="settings-user-name"
                                    value={userName}
                                    onChange={(e) => setUserName(e.target.value)}
                                    placeholder="Enter your name"
                                    className="profile-text-input"
                                />
                                <span className="control-note">This styles personalized workspace greetings.</span>
                            </div>

                            <div className="profile-input-group" style={{ marginTop: '1rem' }}>
                                <label htmlFor="settings-brand-name">Brand or Studio Name</label>
                                <input
                                    type="text"
                                    id="settings-brand-name"
                                    value={brandName}
                                    onChange={(e) => setBrandName(e.target.value)}
                                    placeholder="Enter brand/studio name"
                                    className="profile-text-input"
                                />
                                <span className="control-note">Configures the default folder & asset branding labels.</span>
                            </div>
                        </div>
                    </div>

                    <div className="settings-section">
                        <h3>Appearance</h3>
                        <ToggleSwitch
                            id="theme-toggle"
                            checked={theme === 'dark'}
                            onChange={toggleTheme}
                            label="Dark Mode"
                            note="Switch between light and dark interface themes."
                        />
                    </div>

                    <div className="settings-section">
                        <h3>Notifications</h3>
                        <div className="setting-item">
                            <div className="setting-info">
                                <span className="setting-label">Batch Completion Alerts</span>
                                <p className="setting-description">
                                    Get notified when your Batch Studio queue finishes processing.
                                    <br />
                                    <span className={`status-badge status-${permissionStatus}`}>
                                        Status: {permissionStatus}
                                    </span>
                                </p>
                            </div>
                            <div>
                                {permissionStatus === 'default' && (
                                    <button className="btn btn-primary-outline" onClick={handleRequestPermission}>
                                        Enable
                                    </button>
                                )}
                                {permissionStatus === 'granted' && (
                                    <button className="btn btn-primary-outline" onClick={sendTestNotification}>
                                        Test
                                    </button>
                                )}
                                {permissionStatus === 'denied' && (
                                    <button className="btn" disabled style={{ opacity: 0.5 }}>Blocked</button>
                                )}
                            </div>
                        </div>

                        {permissionStatus === 'denied' && (
                            <div className="settings-help-box">
                                <strong>Notifications are blocked by your browser.</strong>
                                <p>To enable them:</p>
                                <ol>
                                    <li>Click the "Lock" or "Settings" icon in your browser's address bar.</li>
                                    <li>Find "Notifications" or "Permissions".</li>
                                    <li>Change the setting to "Allow" or "Ask".</li>
                                    <li>Reload the page.</li>
                                </ol>
                            </div>
                        )}
                    </div>
                </div>
            </motion.div>
        </motion.div>
    );
};

export default SettingsModal;
