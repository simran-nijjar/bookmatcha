import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/api';
import { arrangeShelves } from '../constants/shelves';

const toDay = (date) => date?.slice(0, 10) || null;

export const toEntry = (entry) => ({
    shelfSlug: entry?.shelfSlug ?? null,
    mediaType: entry?.media_type ?? null,
    startDate: toDay(entry?.start_date),
    finishedDate: toDay(entry?.finished_date),
});

const toReview = (review) => (review ? { id: review.BookReviewID, rating: Number(review.rating) || 0, text: review.written_review || '' } : null);

export const useMyBook = (bookId, isLoggedIn, onReviewsChange) => {
    const [mine, setMine] = useState(null);
    const [hasFailed, setHasFailed] = useState(false);
    const saved = useRef(null);
    const queue = useRef(Promise.resolve());
    const pending = useRef(0);
    const isInDatabase = useRef(false);

    const fetchMine = useCallback(async () => {
        const [review, entry] = await Promise.all([
            api.get('reviews/books/user', { params: { bookId } }),
            api.get(`user-books/${bookId}`),
        ]);
        return { review: toReview(review.data[0]), entry: toEntry(entry.data) };
    }, [bookId]);

    useEffect(() => {
        if (!isLoggedIn) return;
        Promise.all([fetchMine(), api.get('shelves')])
            .then(([book, shelves]) => {
                saved.current = { ...book, shelves: arrangeShelves(shelves.data) };
                setMine(saved.current);
            })
            .catch(() => setHasFailed(true));
    }, [isLoggedIn, fetchMine]);

    const save = (change, send, { isReview = false } = {}) => {
        setMine(change);
        pending.current += 1;

        const attempt = async () => {
            try {
                if (!isInDatabase.current) {
                    await api.post('books/insertbook', { bookId });
                    isInDatabase.current = true;
                }
                await send(saved.current);
                saved.current = change(saved.current);
                if (isReview) {
                    const latest = await fetchMine().catch(() => ({}));
                    saved.current = { ...saved.current, ...latest };
                    await onReviewsChange();
                }
                return { shelfSlug: saved.current.entry.shelfSlug };
            } catch (error) {
                const message = error.response?.status === 400 && error.response.data?.message;
                return { error: message || 'That could not be saved. Please try again.' };
            } finally {
                pending.current -= 1;
                if (pending.current === 0) setMine(saved.current);
            }
        };

        const result = queue.current.then(attempt);
        queue.current = result;
        return result;
    };

    const saveEntry = (changes) => save(
        (current) => ({ ...current, entry: { ...current.entry, ...changes } }),
        ({ entry, shelves }) => {
            const { shelfSlug, mediaType, startDate, finishedDate } = { ...entry, ...changes };
            const shelfId = shelves.find(({ slug }) => slug === shelfSlug).shelf_id;
            return api.post('user-books', { bookId, shelfId, mediaType, startDate, finishedDate });
        }
    );

    const removeFromShelf = () => save(
        (current) => ({ ...current, entry: { ...current.entry, shelfSlug: null } }),
        () => api.delete(`user-books/${bookId}`)
    );

    const saveReview = (changes) => save(
        (current) => ({
            ...current,
            review: { rating: 0, text: '', ...current.review, ...changes },
            entry: { ...current.entry, shelfSlug: current.entry.shelfSlug ?? 'read' },
        }),
        ({ review }) => {
            const { rating, text } = { text: '', ...review, ...changes };
            return (review ? api.put : api.post)('reviews', { bookId, rating, writtenReview: text });
        },
        { isReview: true }
    );

    const removeReview = () => save(
        (current) => ({ ...current, review: null }),
        async ({ review }) => {
            const id = review.id ?? (await fetchMine()).review.id;
            await api.delete(`reviews/${id}`);
        },
        { isReview: true }
    );

    return { mine, hasFailed, saveEntry, removeFromShelf, saveReview, removeReview };
};
