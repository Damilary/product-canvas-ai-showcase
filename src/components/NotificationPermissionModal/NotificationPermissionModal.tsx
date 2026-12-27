
import React, { FC } from 'react';
import './NotificationPermissionModal.css';

interface NotificationPermissionModalProps {
    onClose: () => void;
    onActivate: () => void;
    onOpenSettings: () => void;
}

const NotificationPermissionModal: FC<NotificationPermissionModalProps> = ({ onClose, onActivate, onOpenSettings }) => {
    return (
        <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 2900 }}>
            <div className="modal-content notification-permission-modal" onClick={e => e.stopPropagation()}>
                <div className="notification-icon">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
                </div>
                <div>
                    <h3>Enable Batch Notifications?</h3>
                    <p>We can notify you when your batch finishes processing, so you can multitask freely without checking back.</p>
                </div>
                <div className="notification-actions">
                    <button className="btn" onClick={onActivate}>
                        Activate Notifications
                    </button>
                    <button className="btn btn-primary-outline" onClick={onClose}>
                        No thanks
                    </button>
                </div>
                <button className="btn-settings-link" onClick={() => { onClose(); onOpenSettings(); }}>
                    Manage in User Preferences
                </button>
            </div>
        </div>
    );
};

export default NotificationPermissionModal;
