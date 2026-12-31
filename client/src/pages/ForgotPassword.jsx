import { useState } from 'react';
import { Link } from 'react-router';
import api from '../api/api';
import { AuthPage } from '../components/AuthPage';
import { Field } from '../components/Field';
import { FormMessage } from '../components/FormMessage';
import { LoadingButton } from '../components/LoadingButton';
import { useBusy } from '../components/useBusy';

export const ForgotPassword = () => {
    const [email, setEmail] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const { busy, run } = useBusy();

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
        <AuthPage title="Reset your password" intro="Enter your email and we’ll send you instructions." footer={<>Remembered it? <Link to="/login">Log in</Link></>}>
            <form className="form" onSubmit={(event) => run('request', requestPasswordReset, event)} noValidate>
                <Field id="email" label="Email" type="email" name="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
                <FormMessage error={error} success={message} />
                <LoadingButton type="submit" isLoading={busy !== null} loadingText="Sending...">Send instructions</LoadingButton>
            </form>
        </AuthPage>
    );
};
