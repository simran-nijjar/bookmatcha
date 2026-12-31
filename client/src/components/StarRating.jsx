import { useState } from 'react';
import { StarIcon } from './Icons';

const STARS = [1, 2, 3, 4, 5];
const STAR_SIZE = 30;

const getPointerRating = (event, star) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    return event.clientX - left < width / 2 ? star - 0.5 : star;
};

export const StarRating = ({ rating, onRate, firstStar }) => {
    const [preview, setPreview] = useState(0);
    const shown = preview || rating;

    const handleClick = (event, star) => {
        setPreview(0);
        const isKeyboard = event.detail === 0;
        const chosen = isKeyboard ? (rating === star ? star - 0.5 : star) : getPointerRating(event, star);
        if (chosen !== rating) onRate(chosen);
    };

    return (
        <div className="star-rating" role="group" aria-label="Rate this book" aria-describedby="star-hint" onPointerLeave={() => setPreview(0)}>
            {STARS.map((star) => (
                <button
                    key={star}
                    ref={star === 1 ? firstStar : undefined}
                    type="button"
                    className="star"
                    aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                    aria-pressed={Math.ceil(rating) === star}
                    onPointerMove={(event) => event.pointerType === 'mouse' && setPreview(getPointerRating(event, star))}
                    onClick={(event) => handleClick(event, star)}
                >
                    <StarIcon size={STAR_SIZE} />
                    <span className="star-filled" style={{ width: `${Math.min(Math.max(shown - star + 1, 0), 1) * STAR_SIZE}px` }}><StarIcon size={STAR_SIZE} /></span>
                </button>
            ))}
            <span id="star-hint" className="visually-hidden">Press the same star again for half a star less.</span>
        </div>
    );
};
