import { useState } from 'react';
import '../styles.css';
import { useNavigate, useSearchParams } from 'react-router';
import PasswordChecklist from 'react-password-checklist';
import api from '../api/api';
import { LoadingButton } from '../components/LoadingButton';
import { useBusy } from '../components/useBusy';
import { PasswordInput } from '../components/PasswordInput';

export const ResetPassword = () => {
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const { busy, run } = useBusy();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();

    const token = searchParams.get('token');

    const onChange = (event) => {
        const { name, value } = event.target;
        if (name === 'Password') { 
            setPassword(value); 
        }
        if (name === 'ConfirmPassword') { 
            setConfirmPassword(value); 
        }
    };

    const resetPassword = async (event) => {
        event.preventDefault();
        setError('');
        setMessage('');

        if (!password || !confirmPassword) {
            setError('Please fill out all fields.');
            return;
        }
        if (password !== confirmPassword) {
            setError('Passwords do not match.');
            return;
        }

        try {
            const res = await api.post('users/reset-password', { token, newPassword: password });
            setMessage(res.data.message);
            setTimeout(() => navigate('/login'), 2000);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to reset password.');
        }
    };

    return (
  <div className="page-container">

    <h1 className="title">Reset Password</h1>
    <p className="subtitle">
      Choose a new password for your account.
    </p>

    <div className="auth-wrapper">
      <form className="auth-card" onSubmit={(event) => run('reset', resetPassword, event)} noValidate>

        <PasswordInput
            id="password"
            label="New password"
            name="Password"
            value={password}
            onChange={onChange}
            autoComplete="new-password"
        />

        <PasswordInput
            id="confirm-password"
            label="Confirm new password"
            name="ConfirmPassword"
            value={confirmPassword}
            onChange={onChange}
            autoComplete="new-password"
        />

        <div className="password-checklist-wrapper">
          <PasswordChecklist
            rules={["minLength", "specialChar", "number", "capital", "match"]}
            minLength={8}
            value={password}
            valueAgain={confirmPassword}
            messages={{specialChar: "Password has a special character."}}
          />
        </div>

        <div className="auth-message" role="alert">
          {error && <p className="error-text">{error}</p>}
          {message && <p className="success-text">{message}</p>}
        </div>

        <LoadingButton type="submit" className="theme-custom auth-button" isLoading={busy !== null} loadingText="Resetting..." disabled={message !== ''}>
                        Reset Password
                    </LoadingButton>

        <div className="auth-links">
          <p>
            Remembered your password? <a href="/login">Login</a>
          </p>
        </div>

      </form>
    </div>

  </div>
);


};