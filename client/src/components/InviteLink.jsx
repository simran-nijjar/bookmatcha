import { useEffect, useState } from 'react';
import { FormMessage } from './FormMessage';

const COPIED_MS = 2000;

export const InviteLink = ({ username }) => {
    const [result, setResult] = useState(null);
    const link = `${window.location.origin}/friends?add=${encodeURIComponent(username)}`;

    useEffect(() => {
        if (result !== 'copied') return;
        const timer = setTimeout(() => setResult(null), COPIED_MS);
        return () => clearTimeout(timer);
    }, [result]);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(link);
            setResult('copied');
        } catch {
            setResult('failed');
        }
    };

    return (
        <section className="invite" aria-label="Your username">
            <p className="muted">Friends can add you as</p>
            <div>
                <strong>{username}</strong>
                <button type="button" className="text-button" onClick={copy}>
                    <span aria-live="polite">{result === 'copied' ? 'Copied' : 'Copy invite link'}</span>
                </button>
            </div>
            <FormMessage error={result === 'failed' && `Your link could not be copied. You can copy it here: ${link}`} />
        </section>
    );
};
