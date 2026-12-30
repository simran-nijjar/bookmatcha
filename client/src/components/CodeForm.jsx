import { useEffect, useState } from 'react';

const getSecondsLeft = (time) => Math.max(0, Math.ceil((time - Date.now()) / 1000));

export const CodeForm = ({ email, resendIn, submitLabel, onSubmit, onResend, onCancel }) => {
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [resendAt, setResendAt] = useState(() => Date.now() + resendIn * 1000);
    const [secondsLeft, setSecondsLeft] = useState(resendIn);

    useEffect(() => {
        const update = () => setSecondsLeft(getSecondsLeft(resendAt));
        update();
        const timer = setInterval(update, 500);
        return () => clearInterval(timer);
    }, [resendAt]);

    const run = async (action) => {
        if (busy) return;
        setBusy(true);
        setError('');
        setMessage('');
        try {
            await action();
        } catch (err) {
            const data = err.response?.data;
            if (data?.resendIn) setResendAt(Date.now() + data.resendIn * 1000);
            setError(data?.message || 'Something went wrong. Please try again later.');
        } finally {
            setBusy(false);
        }
    };

    const submit = (event) => {
        event.preventDefault();
        if (code.length !== 6) {
            setMessage('');
            setError('Please enter the 6-digit code.');
            return;
        }
        run(() => onSubmit(code));
    };

    const resend = () => run(async () => {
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

            <button type="submit" className="theme-custom w-100" disabled={busy}>{submitLabel}</button>

            <div className="code-actions">
                <button type="button" className="text-button" onClick={resend} disabled={busy || secondsLeft > 0}>
                    {secondsLeft > 0 ? `Resend code in ${secondsLeft}s` : 'Resend code'}
                </button>
                <button type="button" className="text-button" onClick={onCancel}>Cancel</button>
            </div>
        </form>
    );
};
