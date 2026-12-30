import { useEffect, useRef, useState } from 'react';

const SAVE_DELAY_MS = 800;

const getPointerRating = (event, index) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    return event.clientX - left < width / 2 ? index + 0.5 : index + 1;
};

const describeRating = (rating, max) => (rating > 0 ? `${rating} out of ${max} stars` : 'No rating');

function StarRating({ rating, setRating, max = 5, readOnly = false }) {
    const [hoverRating, setHoverRating] = useState(0);
    const [draftRating, setDraftRating] = useState(null);
    const timer = useRef(null);
    const saving = useRef(false);

    useEffect(() => () => clearTimeout(timer.current), []);

    const value = Number(rating) || 0;
    const displayRating = hoverRating || (draftRating ?? value);

    const save = async (newRating) => {
        clearTimeout(timer.current);
        if (saving.current) return;

        saving.current = true;
        try {
            await setRating?.(newRating);
        } finally {
            saving.current = false;
            setDraftRating(null);
        }
    };

    const handleSliderChange = (event) => {
        if (saving.current) return;

        const newRating = Math.max(0.5, Number(event.target.value));
        setDraftRating(newRating);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => save(newRating), SAVE_DELAY_MS);
    };

    const saveDraft = () => {
        if (draftRating !== null) save(draftRating);
    };

    const stars = [...Array(max)].map((_, index) => {
        let fillPercent = 0;

        if (displayRating >= index + 1) fillPercent = 100;
        else if (displayRating >= index + 0.5) fillPercent = 50;

        const pointerHandlers = readOnly ? {} : {
            onClick: (event) => save(getPointerRating(event, index)),
            onMouseMove: (event) => setHoverRating(getPointerRating(event, index)),
            onMouseLeave: () => setHoverRating(0),
        };

        return (
            <span key={index} className="star" {...pointerHandlers}>
                <span className="star-empty">★</span>
                <span className="star-filled" style={{ width: `${fillPercent}%` }}>★</span>
            </span>
        );
    });

    if (readOnly) {
        return (
            <div className="star-rating" role="img" aria-label={describeRating(value, max)}>
                {stars}
            </div>
        );
    }

    return (
        <div className="star-rating star-rating-editable">
            <input
                type="range"
                className="visually-hidden"
                aria-label="Your rating"
                aria-valuetext={describeRating(draftRating ?? value, max)}
                min="0"
                max={max}
                step="0.5"
                value={draftRating ?? value}
                onChange={handleSliderChange}
                onKeyDown={(event) => event.key === 'Enter' && saveDraft()}
                onBlur={saveDraft}
            />
            <div className="star-rating-stars" aria-hidden="true">{stars}</div>
        </div>
    );
}

export default StarRating;
