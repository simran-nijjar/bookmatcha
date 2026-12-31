import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import api from '../api/api';
import { AuthPage } from '../components/AuthPage';
import { Field } from '../components/Field';
import { FormMessage } from '../components/FormMessage';
import { LoadingButton } from '../components/LoadingButton';
import { useBusy } from '../components/useBusy';
import { getInviteCode, withInvite } from '../utils/invites';

export const VerifyEmailSent = () => {
    const [savedEmail] = useState(() => localStorage.getItem('pendingVerificationEmail'));
    const [email, setEmail] = useState(savedEmail || '');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const { busy, run } = useBusy();
    const inviteCode = getInviteCode(useSearchParams()[0]);

    const resendEmail = async () => {
        setError('');
        setMessage('');
        if (!email.trim()) {
            setError('Please enter your email.');
            return;
        }

        try {
            await api.post('users/resend-verification', { email: email.trim() });
            setMessage('If that account still needs verifying, a new link is on its way.');
        } catch (err) {
            setError(err.response?.status === 429
                ? 'Too many requests. Please try again in an hour.'
                : 'The email could not be sent. Please try again later.');
        }
    };

    return (
        <AuthPage
            title={savedEmail ? 'Check your email' : 'Get a new link'}
            intro={savedEmail ? 'We sent you a link. Open it to activate your account.' : 'Enter the email you signed up with and we’ll send a new verification link.'}
            footer={<>Already verified? <Link to={withInvite('/login', inviteCode)}>Log in</Link></>}
        >
            <form className="form" onSubmit={(event) => run('resend', resendEmail, event)} noValidate>
                {savedEmail
                    ? <p>Didn’t get it? Check your spam folder, or send it again.</p>
                    : <Field id="email" label="Email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />}
                <FormMessage error={error} success={message} />
                <LoadingButton type="submit" className="button button-secondary" isLoading={busy !== null} loadingText="Sending...">Send a new link</LoadingButton>
            </form>
        </AuthPage>
    );
};
