import { useEffect, useState } from 'react';
import api from '../api/api';
import { getErrorMessage } from '../utils/friendActions';
import { FormMessage } from './FormMessage';
import { LoadingButton } from './LoadingButton';
import { useBusy } from './useBusy';

const COPIED_MS = 2000;

export const InviteFriend = () => {
    const [code, setCode] = useState(null);
    const [hasFailed, setHasFailed] = useState(false);
    const [isCopied, setIsCopied] = useState(false);
    const [status, setStatus] = useState({});
    const { busy, run } = useBusy();
    const canShare = typeof navigator.share === 'function';
    const link = `${window.location.origin}/invite/${code}`;

    useEffect(() => {
        api.get('invites/mine').then(({ data }) => setCode(data.code)).catch(() => setHasFailed(true));
    }, []);

    useEffect(() => {
        if (!isCopied) return;
        const timer = setTimeout(() => setIsCopied(false), COPIED_MS);
        return () => clearTimeout(timer);
    }, [isCopied]);

    const copy = async () => {
        setStatus({});
        try {
            await navigator.clipboard.writeText(link);
            setIsCopied(true);
        } catch {
            setStatus({ error: 'Your link could not be copied. Select it above to copy it yourself.' });
        }
    };

    const share = async () => {
        setStatus({});
        try {
            await navigator.share({ title: 'bookmatcha', text: 'Be friends with me on bookmatcha', url: link });
        } catch (error) {
            if (error.name !== 'AbortError') setStatus({ error: 'Your link could not be shared. Try copying it instead.' });
        }
    };

    const reset = () => {
        if (!window.confirm('Reset your invite link? The old one will stop working right away.')) return;
        run('reset', async () => {
            setStatus({});
            try {
                const { data } = await api.post('invites/mine/reset');
                setCode(data.code);
                setIsCopied(false);
                setStatus({ success: 'You have a new link. The old one no longer works.' });
            } catch (error) {
                setStatus({ error: getErrorMessage(error) });
            }
        });
    };

    return (
        <section className="invite-friend">
            <div>
                <h2>Invite a friend</h2>
                <p className="muted">Anyone who opens this link can become your friend, so only send it to people you know.</p>
            </div>
            {hasFailed ? <p className="error-text" role="alert">Your link could not be loaded. Please try again later.</p> : (
                <>
                    <p className="invite-link">{code ? link.replace(/^https?:\/\//, '') : <span className="muted" role="status">Loading your link...</span>}</p>
                    <div className="invite-buttons">
                        <button type="button" className="button" disabled={!code || busy !== null} onClick={copy}>
                            <span aria-live="polite">{isCopied ? 'Copied' : 'Copy link'}</span>
                        </button>
                        {canShare && <button type="button" className="button button-secondary" disabled={!code || busy !== null} onClick={share}>Share…</button>}
                    </div>
                    <div className="invite-reset muted">
                        <span>Works until you reset it</span>
                        <LoadingButton className="text-button" isLoading={busy === 'reset'} disabled={!code} loadingText="Resetting..." onClick={reset}>Reset link</LoadingButton>
                    </div>
                    <FormMessage {...status} />
                </>
            )}
        </section>
    );
};
