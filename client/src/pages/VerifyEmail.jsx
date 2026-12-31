import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import api from '../api/api';
import { AuthPage } from '../components/AuthPage';
import { LoadingButton } from '../components/LoadingButton';

export const VerifyEmail = () => {
    const [searchParams] = useSearchParams();
    const [status, setStatus] = useState('pending');
    const hasRun = useRef(false);

    const handleVerify = async () => {
        if (hasRun.current) return;
        hasRun.current = true;

        const token = searchParams.get('token');
        if (!token) {
            setStatus('error');
            return;
        }

        setStatus('verifying');
        api.post('users/verify-email', { token })
            .then(() => {
                localStorage.removeItem('pendingVerificationEmail');
                setStatus('success');
            })
            .catch(() => setStatus('error'));
    };

    if (status === 'success') {
        return (
            <AuthPage title="Email verified" intro="Your account is ready to use.">
                <Link to="/login" className="button">Log in</Link>
            </AuthPage>
        );
    }

    if (status === 'error') {
        return (
            <AuthPage title="That link didn’t work" intro="It’s invalid or has expired. We can send you a new one.">
                <Link to="/verify-email-sent" className="button">Get a new link</Link>
            </AuthPage>
        );
    }

    return (
        <AuthPage title="Verify your email" intro="One click and your account is ready.">
            <LoadingButton isLoading={status === 'verifying'} loadingText="Verifying..." onClick={handleVerify}>Verify email</LoadingButton>
        </AuthPage>
    );
};
