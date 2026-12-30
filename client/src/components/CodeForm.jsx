import { useEffect, useState } from 'react';
import { LoadingButton } from './LoadingButton';
import { useBusy } from './useBusy';

const getSecondsLeft = (time) => Math.max(0, Math.ceil((time - Date.now()) / 1000));

export const CodeForm = ({ email, resendIn, submitLabel, onSubmit, onResend, onCancel }) => {
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const { busy, run } = useBusy();
    const [resendAt, setResendAt] = useState(() => Date.now() + resendIn * 1000);
    const [secondsLeft, setSecondsLeft] = useState(resendIn);

    useEffect(() => {
        const update = () => setSecondsLeft(getSecondsLeft(resendAt));
        update();
        const timer = setInterval(update, 500);
        return () => clearInterval(timer);
    }, [resendAt]);

    const attempt = (name, action) => run(name, async () => {
        setError('');
        setMessage('');
        try {
            await action();
        } catch (err) {
            const data = err.response?.data;
            if (data?.resendIn) setResendAt(Date.now() + data.resendIn * 1000);
            setError(data?.message || 'Something went wrong. Please try again later.');
        }
    });

    const submit = (event) => {
        event.preventDefault();
        if (code.length !== 6) {
            setMessage('');
            setError('Please enter the 6-digit code.');
            return;
        }
        attempt('submit', () => onSubmit(code));
    };

    const resend = () => attempt('resend', async () => {
        const wait = await onResend();
        setCode('');
        setResendAt(Date.now() + wait * 1000);
        setMessage('We sent you a new code.');
    });

    return (
        <form onSubmit={submit} noValidate>
            <p>We sent a 6-digit code to <strong>{email}</strong>. It expires in 10 minutes.</p>

            <label htmlFor="two-factor-code" className="form-label">6-digit code</label>
            <input
                id="two-factor-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                className="form-control code-input mb-3"
            />

            <div className="auth-message" role="alert">
                {error && <p className="error-text">{error}</p>}
                {message && <p>{message}</p>}
            </div>

            <LoadingButton type="submit" className="theme-custom w-100" isLoading={busy === 'submit'} disabled={busy !== null} loadingText="Checking...">
                {submitLabel}
            </LoadingButton>

            <div className="code-actions">
                <LoadingButton className="text-button" isLoading={busy === 'resend'} disabled={busy !== null || secondsLeft > 0} loadingText="Sending..." onClick={resend}>
                    {secondsLeft > 0 ? `Resend code in ${secondsLeft}s` : 'Resend code'}
                </LoadingButton>
                <button type="button" className="text-button" onClick={onCancel} disabled={busy !== null}>Cancel</button>
            </div>
        </form>
    );
};
