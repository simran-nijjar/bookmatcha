import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import api from '../api/api';
import { AuthPage } from '../components/AuthPage';
import { CodeForm } from '../components/CodeForm';
import { Field } from '../components/Field';
import { FormMessage } from '../components/FormMessage';
import { LoadingButton } from '../components/LoadingButton';
import { PasswordFields } from '../components/PasswordFields';
import { useBusy } from '../components/useBusy';
import { getInviteCode, withInvite } from '../utils/invites';

export const Login = ({ onLogin }) => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [codeStep, setCodeStep] = useState(null);
    const { busy, run } = useBusy();
    const navigate = useNavigate();
    const location = useLocation();
    const inviteCode = getInviteCode(useSearchParams()[0]);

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
        await onLogin?.();
        navigate(inviteCode ? `/invite/${inviteCode}` : location.state?.from || '/home', { replace: true });
    };

    const resendCode = async () => (await api.post('users/login/resend')).data.resendIn;

    const cancelCode = () => {
        setCodeStep(null);
        setPassword('');
        setError('');
    };

    const login = async (event) => {
        event.preventDefault();
        setError('');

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
                setError('That username, email or password is not correct. Please try again.');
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
            <AuthPage title="Check your email" intro="Enter your code to finish logging in.">
                <CodeForm
                    email={codeStep.email}
                    resendIn={codeStep.resendIn}
                    submitLabel="Verify"
                    onSubmit={verifyCode}
                    onResend={resendCode}
                    onCancel={cancelCode}
                />
            </AuthPage>
        );
    }

    return (
        <AuthPage title="Log in" intro="Welcome back to bookmatcha." footer={<>New here? <Link to={withInvite('/register', inviteCode)}>Create an account</Link></>}>
            <form className="form" onSubmit={(event) => run('login', login, event)} noValidate>
                <Field
                    id="username"
                    label="Username or email"
                    type="text"
                    name="Username"
                    autoComplete="username"
                    autoCapitalize="none"
                    value={username}
                    onChange={onChange}
                />
                <PasswordFields fields={[{ id: 'password', label: 'Password', name: 'Password', value: password, onChange, autoComplete: 'current-password' }]}>
                    <Link to="/forgot-password">Forgot password?</Link>
                </PasswordFields>
                <FormMessage error={error} />
                <LoadingButton type="submit" isLoading={busy !== null} loadingText="Logging in...">Log in</LoadingButton>
            </form>
        </AuthPage>
    );
};
