import React, { FC, ChangeEvent } from 'react';
import './ToggleSwitch.css';

interface ToggleSwitchProps {
    id: string;
    checked: boolean;
    onChange: (e: ChangeEvent<HTMLInputElement>) => void;
    label: string;
    note?: string;
    disabled?: boolean;
}

const ToggleSwitch: FC<ToggleSwitchProps> = ({ id, checked, onChange, label, note, disabled = false }) => (
    <div className={`toggle-switch-container ${disabled ? 'disabled' : ''}`}>
        <div className="toggle-switch-text">
            <label className="label-text" htmlFor={id}>{label}</label>
            {note && <small className="control-note">{note}</small>}
        </div>
        <div className="toggle-switch">
            <input type="checkbox" id={id} checked={checked} onChange={onChange} disabled={disabled} />
            <label className="toggle-slider" htmlFor={id}></label>
        </div>
    </div>
);

export default ToggleSwitch;
