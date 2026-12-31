import { StarIcon } from './Icons';
import { countOf, formatRating } from '../utils/format';

export const Rating = ({ rating, count, note }) => {
    const value = formatRating(rating);
    const details = note ?? (count === undefined ? '' : `(${count})`);
    const spoken = note ?? (count === undefined ? '' : countOf(count, 'rating'));

    return (
        <span className="rating" role="img" aria-label={[`${value} out of 5`, spoken].filter(Boolean).join(', ')}>
            <StarIcon />
            <strong>{value}</strong>
            {details && <span className="muted">{details}</span>}
        </span>
    );
};
