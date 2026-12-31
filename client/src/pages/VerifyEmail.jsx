import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import api from '../api/api';
import { AuthPage } from '../components/AuthPage';
import { LoadingButton } from '../components/LoadingButton';

export const VerifyEmail = () => {
    const [searchParams] = useSearchParams();
    const [status, setStatus] = useState('pending');
    const [invite, setInvite] = useState(null);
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
            .then(({ data }) => {
                setInvite(data?.invite ?? null);
                localStorage.removeItem('pendingVerificationEmail');
                setStatus('success');
            })
            .catch(() => setStatus('error'));
    };

    if (status === 'success') {
        const inviteNote = invite && (invite.isAdded ? `You and ${invite.username} are friends.` : 'The invite link you used doesn’t work anymore, so nobody was added. Ask your friend to send you a new one.');
        return (
            <AuthPage title="Email verified" intro={['Your account is ready to use.', inviteNote].filter(Boolean).join(' ')}>
                <Link to="/login" state={invite?.isAdded ? { from: '/friends' } : undefined} className="button">Log in</Link>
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
