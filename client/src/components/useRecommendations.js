import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/api';
import { WANT_TO_READ, moveToShelf, removeFromShelf, saveForLater } from '../utils/shelfActions';

const UNCHANGED = { status: null, isSaved: false };
const HIDDEN_REASONS = { removed: null, taste: 'taste', author: 'author' };

const isHidden = ({ status }) => status in HIDDEN_REASONS;

const getShelf = ({ status, isSaved }) => {
    if (status === 'read') return 'read';
    return isSaved ? WANT_TO_READ : null;
};

const send = async (bookId, from, to) => {
    if (from === UNCHANGED) await api.post('books/insertbook', { bookId });

    const shelf = getShelf(to);
    if (shelf !== getShelf(from)) {
        if (shelf === null) await removeFromShelf(bookId);
        else if (getShelf(from) === null && shelf === WANT_TO_READ) await saveForLater(bookId);
        else await moveToShelf(bookId, shelf);
    }

    if (isHidden(to)) {
        if (to.status !== from.status) await api.put(`recommendations/hidden/${bookId}`, { reason: HIDDEN_REASONS[to.status] });
    } else if (isHidden(from)) {
        await api.delete(`recommendations/hidden/${bookId}`);
    }
};

export const useRecommendations = () => {
    const [result, setResult] = useState(null);
    const [hasFailed, setHasFailed] = useState(false);
    const [hidden, setHidden] = useState(null);
    const [hiddenFailed, setHiddenFailed] = useState(false);
    const [states, setStates] = useState({});
    const [failedBooks, setFailedBooks] = useState({});
    const confirmed = useRef({});
    const queues = useRef({});
    const pending = useRef({});

    const loadBooks = useCallback(async () => {
        const { data } = await api.get('recommendations');
        confirmed.current = {};
        setStates({});
        setResult(data);
    }, []);

    const loadHidden = useCallback(async () => {
        try {
            setHidden((await api.get('recommendations/hidden')).data);
            setHiddenFailed(false);
        } catch {
            setHiddenFailed(true);
        }
    }, []);

    useEffect(() => {
        loadBooks().catch(() => setHasFailed(true));
        loadHidden();
    }, [loadBooks, loadHidden]);

    const getState = (bookId) => states[bookId] ?? UNCHANGED;

    const change = (bookId, changes) => {
        const next = { ...getState(bookId), ...changes };
        const show = (state) => setStates((current) => ({ ...current, [bookId]: state }));
        show(next);
        setFailedBooks((current) => ({ ...current, [bookId]: false }));
        pending.current[bookId] = (pending.current[bookId] ?? 0) + 1;

        const attempt = async () => {
            const from = confirmed.current[bookId] ?? UNCHANGED;
            try {
                await send(bookId, from, next);
                confirmed.current[bookId] = next;
                if (from.status !== next.status) await loadHidden();
                return true;
            } catch {
                setFailedBooks((current) => ({ ...current, [bookId]: true }));
                return false;
            } finally {
                pending.current[bookId] -= 1;
                if (pending.current[bookId] === 0) show(confirmed.current[bookId] ?? UNCHANGED);
            }
        };

        queues.current[bookId] = (queues.current[bookId] ?? Promise.resolve()).then(attempt);
        return queues.current[bookId];
    };

    const showAgain = async (bookIds) => {
        const isOnPage = (bookId) => isHidden(getState(bookId));
        const others = bookIds.filter((bookId) => !isOnPage(bookId));
        const results = await Promise.all([
            ...bookIds.filter(isOnPage).map((bookId) => change(bookId, { status: null })),
            ...others.map((bookId) => api.delete(`recommendations/hidden/${bookId}`).then(() => true, () => false)),
        ]);
        if (others.length > 0) {
            await Promise.all([loadHidden(), loadBooks().catch(() => {})]);
        }
        return results.every(Boolean);
    };

    return { result, hasFailed, hidden, hiddenFailed, getState, failedBooks, change, showAgain };
};
