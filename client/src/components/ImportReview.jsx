import { SHELVES } from '../constants/shelves';
import { countOf } from '../utils/format';
import { MAX_BOOKS, MAX_REVIEW_LENGTH, chooseBooks } from '../utils/libraryFile';
import { FormMessage } from './FormMessage';
import { LoadingButton } from './LoadingButton';

const Choice = ({ label, note, count, ...props }) => (
    <label className="import-choice">
        <input type="checkbox" {...props} />
        <span><strong>{label}</strong>{note && <span className="muted">{note}</span>}</span>
        {count && <span className="muted">{count}</span>}
    </label>
);

export const ImportReview = ({ library, choices, isStarting, error, onChange, onImport, onDifferentFile }) => {
    const { shelves, ratings, reviews } = choices;
    const chosen = library.books.filter(({ shelf }) => shelves.includes(shelf));
    const ratingCount = chosen.filter(({ rating }) => rating !== null).length;
    const withReviews = chosen.filter(({ review }) => review);
    const longReviews = withReviews.filter(({ review }) => review.length > MAX_REVIEW_LENGTH).length;
    const isTooMany = chosen.length > MAX_BOOKS;

    const toggleShelf = (slug) => onChange({ ...choices, shelves: shelves.includes(slug) ? shelves.filter((other) => other !== slug) : [...shelves, slug] });

    return (
        <>
            <fieldset disabled={isStarting}>
                <legend className="visually-hidden">Shelves to import</legend>
                {SHELVES.map(({ slug, name }) => {
                    const count = library.books.filter(({ shelf }) => shelf === slug).length;
                    return count > 0 && <Choice key={slug} label={name} count={countOf(count, 'book')} checked={shelves.includes(slug)} onChange={() => toggleShelf(slug)} />;
                })}
                {library.otherShelves > 0 && <p className="muted import-small">{countOf(library.otherShelves, 'book')} on other Goodreads shelves won’t be added, because we don’t have a matching shelf.</p>}
            </fieldset>
            <section>
                <h2>What to bring with them</h2>
                <fieldset disabled={isStarting}>
                    <legend className="visually-hidden">What to bring with them</legend>
                    {ratingCount > 0 && <Choice label={countOf(ratingCount, 'rating')} note="Ratings are public on bookmatcha." checked={ratings} onChange={() => onChange({ ...choices, ratings: !ratings })} />}
                    {withReviews.length > 0 && (
                        <Choice
                            label={countOf(withReviews.length, 'review')}
                            note={ratings ? 'Reviews are public and show your username.' : 'Reviews need their ratings, so add those first.'}
                            checked={ratings && reviews}
                            disabled={!ratings}
                            onChange={() => onChange({ ...choices, reviews: !reviews })}
                        />
                    )}
                </fieldset>
                {ratings && reviews && longReviews > 0 && <p className="muted import-small">{countOf(longReviews, 'review')} will be cut to {MAX_REVIEW_LENGTH.toLocaleString('en-US')} characters, the most we can show.</p>}
                {library.unratedReviews > 0 && <p className="muted import-small">{countOf(library.unratedReviews, 'review')} without a star rating won’t be added, because reviews here need one.</p>}
                <p className="muted">Finish dates come too. We never import your private notes. Books you already have here won’t change.</p>
            </section>
            <FormMessage error={isTooMany ? `You can import up to ${MAX_BOOKS.toLocaleString('en-US')} books at a time. Untick a shelf and import it later.` : error} />
            <div className="import-actions">
                <LoadingButton className="button" isLoading={isStarting} loadingText="Starting..." disabled={chosen.length === 0 || isTooMany} onClick={() => onImport(chooseBooks(library.books, choices))}>
                    {chosen.length === 0 ? 'Choose a shelf' : `Import ${countOf(chosen.length, 'book')}`}
                </LoadingButton>
                <button type="button" className="text-button" disabled={isStarting} onClick={onDifferentFile}>Use a different file</button>
            </div>
        </>
    );
};
