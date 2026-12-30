import { useState } from 'react';
import '../styles.css';
import { useNavigate } from 'react-router';
import PasswordChecklist from "react-password-checklist";
import api from '../api/api';
import { LoadingButton } from '../components/LoadingButton';
import { useBusy } from '../components/useBusy';
import { PasswordInput } from '../components/PasswordInput';

export const Register = () => {
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const { busy, run } = useBusy();
    const navigate = useNavigate();

    const onChange = (event) => {
        const { name, value } = event.target;
        if (name === 'Username') {
            setUsername(value.toLowerCase());
        } else if (name === 'Email') {
            setEmail(value);
        } else if (name === 'Password') {
            setPassword(value);
        } else if (name === 'ConfirmPassword') {
            setConfirmPassword(value);
        }
    };

  // Check if email is of valid format
    const validateEmail = (email) => {
        const regex = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,63}$/i;
        return regex.test(String(email).toLowerCase());
    };

  // Check if password meets the requirements
  // Length 8-72, must include at least one number, one special character, and one capital letter
    const validatePassword = () => {
        const regex = /^(?=.*[0-9])(?=.*[a-z])(?=.*[A-Z])(?=.*\W)(?!.* ).{8,72}$/;
        return regex.test(String(password));
    };

    const validateUsername = () => {
        const trimmed = username.trim();
        if (trimmed.length < 3 || trimmed.length > 20) {
            setError('Username must be between 3-20 characters');
            return false;
        }
    const regex = /^[a-z0-9._]+$/;
        if (!regex.test(trimmed)) {
            setError('Username can only contain letters, numbers, dots, and underscores');
            return false;
        }
        return true;
    };

  // Check if all fields are filled out
    const validateFields = () => {
        if (!username.trim() || !email.trim() || !password.trim() || !confirmPassword.trim()) {
            setError('Please fill out all fields.');
            return false;
        }
        if (password !== confirmPassword) {
            setError('Passwords do not match.');
            return false;
        }
        if (!validatePassword()) {
            setError('Password does not meet requirements');
            return false;
        }
        if (!validateUsername()) {
            return false;
        }
        return true;
    };

    const register = async (event) => {
        event.preventDefault();

        if (!validateFields()) {
        return;
        }
        if (!validateEmail(email)) {
            setError('Invalid email format. Please enter a valid email.');
            return;
        }
        try {
            const res = await api.post('users', { username, email, password });
            if (res.status === 201) {
                localStorage.setItem('pendingVerificationEmail', email);
                navigate('/verify-email-sent');
            }
        } catch (err) {
            if (err.response?.status === 409) {
                setError('Username is already taken. Try a different username.');
            } else if (err.response?.status === 400 && err.response?.data?.message.includes('inappropriate')) {
                setError('Username contains inappropriate language. Please choose a different username.');
            } else if (err.response?.status === 429) {
                setError('Too many attempts. Please try again in an hour.');
            }
            else {
                setError('Registration failed. Please try again later.');
            }
        }
    };

    return (
        <div className="page-container">

            <h1 className="title">Register</h1>
            <p className="subtitle">Create your bookmatcha account</p>

            <div className="auth-wrapper">
                <form className="auth-card" onSubmit={(event) => run('register', register, event)} noValidate>

                    <label htmlFor="username" className="form-label">Username</label>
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

                    <label htmlFor="email" className="form-label">Email</label>
                    <input
                        id="email"
                        type="email"
                        name="Email"
                        autoComplete="email"
                        value={email}
                        onChange={onChange}
                        className="form-control mb-3"
                    />

                    <PasswordInput
                        id="password"
                        label="Password"
                        name="Password"
                        value={password}
                        onChange={onChange}
                        autoComplete="new-password"
                    />

                    <PasswordInput
                        id="confirm-password"
                        label="Confirm password"
                        name="ConfirmPassword"
                        value={confirmPassword}
                        onChange={onChange}
                        autoComplete="new-password"
                    />

                    <div className="password-checklist-wrapper">
                        <PasswordChecklist
            rules={["minLength","specialChar","number","capital","match"]}
                            minLength={8}
                            value={password}
                            valueAgain={confirmPassword}
            messages={{specialChar: "Password has a special character."}}
                        />
                    </div>

                    <div className="auth-message" role="alert">
                        {error && <p className="error-text">{error}</p>}
                    </div>

                    <LoadingButton type="submit" className="theme-custom w-100" isLoading={busy !== null} loadingText="Creating your account...">
                        Register
                    </LoadingButton>

                    <div className="auth-links">
                        <p>Already have an account? <a href="/login">Login</a></p>
                    </div>

                </form>
            </div>

        </div>
    );
};