import { useLayoutEffect, useRef, useState } from 'react';
import { Field } from './Field';
import { FormMessage } from './FormMessage';
import { LoadingButton } from './LoadingButton';
import { StarRating } from './StarRating';
import { useBusy } from './useBusy';
import { formatRating } from '../utils/format';

const MAX_REVIEW_LENGTH = 2000;
const COUNT_FROM = 1800;
const CLEAR_QUESTION = 'Clear your rating? Your written review will be deleted too, because a review needs a rating.';

export const YourReview = ({ review, isOnShelf, onSave, onRemove }) => {
    const [draft, setDraft] = useState(null);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const { busy, run } = useBusy();
    const firstStar = useRef(null);
    const reviewButton = useRef(null);
    const nextFocus = useRef(null);
    const rating = review?.rating ?? 0;
    const isWriting = draft !== null;
    const remaining = MAX_REVIEW_LENGTH - (draft?.length ?? 0);

    useLayoutEffect(() => {
        if (!nextFocus.current) return;
        const target = nextFocus.current === 'text' ? document.getElementById('review') : nextFocus.current.current;
        nextFocus.current = null;
        target?.focus();
    });

    const save = async (action, success) => {
        setMessage('');
        setError('');
        const result = await action();
        if (result.error) {
            setError(result.error);
            return false;
        }
        setMessage(!isOnShelf && result.shelfSlug === 'read' ? `${success}, and added to your Read shelf.` : `${success}.`);
        return true;
    };

    const clear = () => {
        if (review.text.trim() && !window.confirm(CLEAR_QUESTION)) return;
        nextFocus.current = firstStar;
        save(async () => {
            const { error: clearError } = await onRemove();
            return { error: clearError };
        }, 'Rating cleared');
    };

    const post = async () => {
        if (!rating) {
            setMessage('');
            setError('Please choose a star rating first.');
            return;
        }
        if (await save(() => onSave({ text: draft }), 'Your review was posted')) {
            nextFocus.current = reviewButton;
            setDraft(null);
        }
    };

    const startWriting = () => {
        nextFocus.current = 'text';
        setMessage('');
        setError('');
        setDraft(review?.text ?? '');
    };

    const cancel = () => {
        nextFocus.current = reviewButton;
        setError('');
        setDraft(null);
    };

    return (
        <section className="book-section your-review">
            <h2>{rating ? 'Your rating' : 'Read it? Rate it'}</h2>
            <div className="your-rating">
                <StarRating rating={rating} firstStar={firstStar} onRate={(newRating) => save(() => onSave({ rating: newRating }), 'Rating saved')} />
                <span className="muted">{rating ? `${formatRating(rating)} out of 5` : 'Not rated yet'}</span>
                {rating > 0 && <button type="button" className="text-button" aria-label="Clear your rating" onClick={clear}>Clear</button>}
            </div>
            <p className="success-text review-status" aria-live="polite">{message}</p>
            {isWriting ? (
                <form className="form" onSubmit={(event) => run('post', post, event)}>
                    <Field id="review" label="Your review" as="textarea" rows={5} maxLength={MAX_REVIEW_LENGTH} placeholder="What stayed with you?" value={draft} readOnly={busy !== null} aria-describedby="review-note" onChange={(event) => setDraft(event.target.value)} />
                    <p id="review-note" className="muted review-note">Your review, rating and username will be visible to everyone.</p>
                    <FormMessage error={error} />
                    <div className="form-actions review-actions">
                        <LoadingButton type="submit" isLoading={busy !== null} disabled={!draft.trim()} loadingText="Posting...">Post review</LoadingButton>
                        <button type="button" className="text-button" disabled={busy !== null} onClick={cancel}>Cancel</button>
                        {remaining < MAX_REVIEW_LENGTH - COUNT_FROM && <span className="muted">{remaining} characters left</span>}
                    </div>
                </form>
            ) : (
                <>
                    <FormMessage error={error} />
                    <button ref={reviewButton} type="button" className="button button-secondary button-start" onClick={startWriting}>
                        {review?.text.trim() ? 'Edit your review' : 'Write a review'}
                    </button>
                </>
            )}
        </section>
    );
};
