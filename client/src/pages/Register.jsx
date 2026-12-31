import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import api from '../api/api';
import { AuthPage } from '../components/AuthPage';
import { Field } from '../components/Field';
import { FormMessage } from '../components/FormMessage';
import { LoadingButton } from '../components/LoadingButton';
import { PasswordFields } from '../components/PasswordFields';
import { useBusy } from '../components/useBusy';
import { getPasswordError } from '../utils/passwords';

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

    const validateEmail = (email) => {
        const regex = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,63}$/i;
        return regex.test(String(email).toLowerCase());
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

    const validateFields = () => {
        if (!username.trim() || !email.trim()) {
            setError('Please fill out all fields.');
            return false;
        }
        const passwordError = getPasswordError(password, confirmPassword);
        if (passwordError) {
            setError(passwordError);
            return false;
        }
        if (!validateUsername()) {
            return false;
        }
        return true;
    };

    const register = async (event) => {
        event.preventDefault();

        setError('');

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
            } else {
                setError('Registration failed. Please try again later.');
            }
        }
    };

    return (
        <AuthPage title="Create your account" intro="Start getting matcha-ed with books." footer={<>Already have an account? <Link to="/login">Log in</Link></>}>
            <form className="form" onSubmit={(event) => run('register', register, event)} noValidate>
                <Field id="username" label="Username" type="text" name="Username" autoComplete="username" autoCapitalize="none" value={username} onChange={onChange} />
                <Field id="email" label="Email" type="email" name="Email" autoComplete="email" value={email} onChange={onChange} />
                <PasswordFields
                    fields={[
                        { id: 'password', label: 'Password', name: 'Password', value: password, onChange, autoComplete: 'new-password' },
                        { id: 'confirm-password', label: 'Confirm password', name: 'ConfirmPassword', value: confirmPassword, onChange, autoComplete: 'new-password' },
                    ]}
                    checklist={{ password, confirmation: confirmPassword }}
                />
                <FormMessage error={error} />
                <LoadingButton type="submit" isLoading={busy !== null} loadingText="Creating your account...">Create account</LoadingButton>
            </form>
        </AuthPage>
    );
};
