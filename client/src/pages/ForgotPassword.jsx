import { useState } from 'react';
import '../styles.css';
import api from '../api/api';
import { LoadingButton } from '../components/LoadingButton';
import { useBusy } from '../components/useBusy';

export const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const { busy, run } = useBusy();

    const onChange = (event) => {
        setEmail(event.target.value);
    };

  const requestPasswordReset = async (event) => {
    event.preventDefault();
    setMessage('');
    setError('');

    if (!email) {
      setError('Please enter your email.');
      return;
    }

    try {
      const res = await api.post('users/request-password-reset', { email });

      if (res.status === 200) {
        setMessage(
          'If an account with this email exists, instructions to reset your password will be sent.'
        );
      }
    } catch (err) {
      setError(
        err.response?.status === 429
          ? 'Too many requests. Please try again in an hour.'
          : 'Something went wrong while trying to send reset instructions. Please try again later.'
      );
    }
  };

  return (
    <div className="page-container">
      <h1 className="title">Reset Your Password</h1>
      <p className="subtitle">
        Enter your email below to receive instructions to reset your password.
      </p>

      <div className="auth-wrapper">
        <form className="auth-card" onSubmit={(event) => run('request', requestPasswordReset, event)} noValidate>
          <label htmlFor="email" className="form-label">Email</label>
          <input
            id="email"
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={onChange}
            className="auth-input"
          />

          <div className="auth-message" role="alert">
            {message && <p className="success-text">{message}</p>}
            {error && <p className="error-text">{error}</p>}
          </div>

          <LoadingButton type="submit" className="theme-custom auth-button" isLoading={busy !== null} loadingText="Sending...">
                        Reset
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