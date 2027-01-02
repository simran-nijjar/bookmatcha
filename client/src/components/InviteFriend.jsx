import { useEffect, useState } from 'react';
import api from '../api/api';
import { getErrorMessage } from '../utils/friendActions';
import { ConfirmDialog } from './ConfirmDialog';
import { FormMessage } from './FormMessage';
import { useBusy } from './useBusy';

const COPIED_MS = 2000;

export const InviteFriend = () => {
    const [code, setCode] = useState(null);
    const [hasFailed, setHasFailed] = useState(false);
    const [isCopied, setIsCopied] = useState(false);
    const [isAsking, setIsAsking] = useState(false);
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
            setStatus({ error: 'Your link could not be copied. Select it to copy it yourself.' });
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

    const reset = () => run('reset', async () => {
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

    return (
        <section>
            <div>
                <h2>Invite a friend</h2>
                <p className="muted">Anyone with this link can become your friend.</p>
            </div>
            {hasFailed ? <p className="error-text" role="alert">Your link could not be loaded. Please try again later.</p> : (
                <div>
                    <div className="field">
                        <div className="invite-label">
                            <label htmlFor="invite-link">Your invite link</label>
                            <button type="button" className="text-button text-button-danger" disabled={!code} aria-busy={busy === 'reset'} onClick={() => setIsAsking(true)}>{busy === 'reset' ? 'Resetting...' : 'Reset link'}</button>
                        </div>
                        <div className={canShare ? 'friend-row invite-row-share' : 'friend-row'}>
                            <input
                                id="invite-link"
                                readOnly
                                value={code ? link : 'Loading your link...'}
                                disabled={!code}
                                onFocus={(event) => event.target.select()}
                                onClick={(event) => event.target.select()}
                            />
                            <button type="button" className="button" disabled={!code || busy !== null} onClick={copy}>{isCopied ? 'Copied' : 'Copy link'}</button>
                            {canShare && <button type="button" className="button button-secondary invite-share" disabled={!code || busy !== null} onClick={share}>Share</button>}
                        </div>
                    </div>
                    <span className="visually-hidden" role="status">{isCopied && 'Link copied'}</span>
                    {isAsking && (
                        <ConfirmDialog
                            question="Reset your invite link? The old one will stop working right away."
                            confirmLabel="Reset link"
                            onConfirm={reset}
                            onClose={() => setIsAsking(false)}
                        />
                    )}
                    <FormMessage {...status} />
                </div>
            )}
        </section>
    );
};
