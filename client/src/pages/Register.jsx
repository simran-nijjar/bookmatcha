import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import api from '../api/api';
import { AuthPage } from '../components/AuthPage';
import { Field } from '../components/Field';
import { FormMessage } from '../components/FormMessage';
import { LoadingButton } from '../components/LoadingButton';
import { PasswordFields } from '../components/PasswordFields';
import { useBusy } from '../components/useBusy';
import { getInviteCode, INVITE_GONE_TITLE, withInvite } from '../utils/invites';
import { MINIMUM_AGE } from '../utils/pageInfo';
import { getPasswordError } from '../utils/passwords';

export const Register = () => {
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const { busy, run } = useBusy();
    const navigate = useNavigate();
    const inviteCode = getInviteCode(useSearchParams()[0]);
    const [inviter, setInviter] = useState(null);
    const [isInviteGone, setIsInviteGone] = useState(false);
    const usedCode = isInviteGone ? null : inviteCode;

    useEffect(() => {
        if (!inviteCode) return;
        api.get(`pages/invites/${inviteCode}`)
            .then(({ data }) => setInviter(data.username))
            .catch((err) => setIsInviteGone(err.response?.data?.code === 'page_not_found'));
    }, [inviteCode]);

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
            const res = await api.post('users', { username, email, password, ...(usedCode && { inviteCode: usedCode }) });
            if (res.status === 201) {
                localStorage.setItem('pendingVerificationEmail', email);
                navigate(withInvite('/verify-email-sent', usedCode));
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
        <AuthPage title="Create your account" intro="Start getting matcha-ed with books." footer={<>Already have an account? <Link to={withInvite('/login', usedCode)}>Log in</Link></>}>
            {inviteCode && (
                <p className="register-invite" role="status">
                    {isInviteGone ? `${INVITE_GONE_TITLE}. You can still create an account.` : `You and ${inviter ?? 'the person who invited you'} will be friends once you verify your email.`}
                </p>
            )}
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
                <p className="register-privacy">By creating an account, you confirm that you’re {MINIMUM_AGE} or older. Our <Link to="/privacy" target="_blank">privacy policy</Link> explains how we use your information. Written reviews are public.</p>
                <FormMessage error={error} />
                <LoadingButton type="submit" isLoading={busy !== null} loadingText="Creating your account...">Create account</LoadingButton>
            </form>
        </AuthPage>
    );
};
