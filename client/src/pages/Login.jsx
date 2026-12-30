import { useState } from 'react';
import '../styles.css';
import { useLocation, useNavigate } from "react-router";
import api from '../api/api';
import { LoadingButton } from '../components/LoadingButton';
import { useBusy } from '../components/useBusy';
import { CodeForm } from '../components/CodeForm';
import { PasswordInput } from '../components/PasswordInput';

// This file contains the form the user sees when they login and the login processes

export const Login = ({ onLogin }) => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [codeStep, setCodeStep] = useState(null);
    const { busy, run } = useBusy();
    const navigate = useNavigate();
    const location = useLocation();

    const onChange = (event) => {
        const { name, value } = event.target;
        if (name === 'Username') {
            setUsername(value.includes('@') ? value : value.toLowerCase());
        } else if (name === 'Password') {
            setPassword(value);
        }
    };

    const verifyCode = async (code) => {
        await api.post('users/login/verify', { code });
        onLogin?.();
        navigate(location.state?.from || "/home", { replace: true });
    };

    const resendCode = async () => (await api.post('users/login/resend')).data.resendIn;

    const cancelCode = () => {
        setCodeStep(null);
        setPassword('');
        setError('');
    };

    // Method to handle login
    const login = async (event) => {
        event.preventDefault();

        if (!username || !password) {
            setError('Please enter both username or email and password.');
            return;
        }
        if (username.includes('@')) {
            const emailRegex = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,63}$/i;
            if (!emailRegex.test(username)) {
                setError('Please enter a valid email address.');
                return;
            }
        }
        try {
            const res = await api.post('users/login', { username, password });

            setCodeStep(res.data);
        } catch (err) {
            if (err.response?.status === 403) {
                setError('Please verify your email before logging in. Check your inbox.');
            } else if (err.response?.status === 401) {
                setError('Invalid username/email or password please try again.');
            } else if (err.response?.status === 429) {
                setError(err.response.data?.message?.includes('codes')
                    ? err.response.data.message
                    : 'Too many login attempts. Please try again in 15 minutes.');
            } else {
                setError('Login failed. Please try again later.');
            }
        }
    };

    if (codeStep) {
        return (
            <div className="page-container">
                <h1 className="title">Check your email</h1>
                <p className="subtitle">Enter your code to finish logging in</p>
                <div className="auth-wrapper">
                    <div className="auth-card">
                        <CodeForm
                            email={codeStep.email}
                            resendIn={codeStep.resendIn}
                            submitLabel="Verify"
                            onSubmit={verifyCode}
                            onResend={resendCode}
                            onCancel={cancelCode}
                        />
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="page-container">

            <h1 className="title">Login</h1>
            <p className="subtitle">Welcome back to bookmatcha</p>

            <div className="auth-wrapper">
                <form className="auth-card" onSubmit={(event) => run('login', login, event)} noValidate>

                    <label htmlFor="username" className="form-label">Username or email</label>
                    <input
                        id="username"
                        type="text"
                        name="Username"
                        autoComplete="username"
                        autoCapitalize="none"
                        value={username}
                        onChange={onChange}
                        className="form-control mb-3"
                    />

                    <PasswordInput
                        id="password"
                        label="Password"
                        name="Password"
                        value={password}
                        onChange={onChange}
                        autoComplete="current-password"
                    />

                    <div className="auth-message" role="alert">
                        {error && <p className="error-text">{error}</p>}
                    </div>

                    <LoadingButton type="submit" className="theme-custom w-100" isLoading={busy !== null} loadingText="Logging in...">
                        Login
                    </LoadingButton>

                    <div className="auth-links">
                        <p>Forgot password? <a href="/forgot-password">Reset</a></p>
                        <p>Don't have an account? <a href="/register">Register</a></p>
                    </div>

                </form>
            </div>

        </div>
    );
};