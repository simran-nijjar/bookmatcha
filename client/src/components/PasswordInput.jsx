import { useState } from 'react';
import { FaEye, FaEyeSlash } from 'react-icons/fa';

export const PasswordInput = ({ id, label, ...inputProps }) => {
    const [isVisible, setIsVisible] = useState(false);

    return (
        <>
            <label htmlFor={id} className="form-label">{label}</label>
            <div className="password-wrapper">
                <input
                    id={id}
                    type={isVisible ? 'text' : 'password'}
                    className="form-control mb-3"
                    {...inputProps}
                />
                <button
                    type="button"
                    className="password-toggle"
                    aria-label={`${isVisible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
                    onClick={() => setIsVisible(!isVisible)}
                >
                    {isVisible ? <FaEye /> : <FaEyeSlash />}
                </button>
            </div>
        </>
    );
};
