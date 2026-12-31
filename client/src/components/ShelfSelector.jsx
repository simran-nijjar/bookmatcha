import { useEffect, useRef, useState } from 'react';
import api from '../api/api';
import { arrangeShelves } from '../constants/shelves';
import { Field } from './Field';
import { FormMessage } from './FormMessage';
import { LoadingButton } from './LoadingButton';
import { useBusy } from './useBusy';

const MEDIA_TYPES = [
    { value: 'print', label: 'Print' },
    { value: 'ebook', label: 'E-book' },
    { value: 'audiobook', label: 'Audiobook' },
];

const hasStarted = (slug) => slug !== 'want_to_read';
const hasFinished = (slug) => hasStarted(slug) && slug !== 'reading';
const toDay = (date) => date?.slice(0, 10) || '';

const ReadingDetails = ({ entry, onSave, onRemove }) => {
    const [mediaType, setMediaType] = useState(entry.media_type || '');
    const [startDate, setStartDate] = useState(toDay(entry.start_date));
    const [finishedDate, setFinishedDate] = useState(toDay(entry.finished_date));
    const [error, setError] = useState('');
    const { busy, run } = useBusy();

    const save = async () => {
        if (startDate && finishedDate && finishedDate < startDate) {
            setError('The finish date cannot be before the start date.');
            return;
        }
        setError('');
        await onSave({ mediaType, startDate, finishedDate });
    };

    const remove = async () => {
        if (window.confirm('Remove this book from your shelf? Its dates and format will be deleted.')) await onRemove();
    };

    return (
        <form className="shelf-details" onSubmit={(event) => run('save', save, event)} noValidate>
            {hasStarted(entry.shelfSlug) && (
                <>
                    <Field id="media-type" label="Format" as="select" value={mediaType} onChange={(event) => setMediaType(event.target.value)}>
                        <option value="">Not set</option>
                        {MEDIA_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                    </Field>
                    <Field id="start-date" label="Started" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
                </>
            )}
            {hasFinished(entry.shelfSlug) && (
                <Field id="finished-date" label="Finished" type="date" value={finishedDate} onChange={(event) => setFinishedDate(event.target.value)} />
            )}
            <FormMessage error={error} />
            <div className="form-actions">
                {hasStarted(entry.shelfSlug) && (
                    <LoadingButton type="submit" className="button button-secondary" isLoading={busy === 'save'} disabled={busy !== null} loadingText="Saving...">
                        Save details
                    </LoadingButton>
                )}
                <LoadingButton className="text-button text-button-danger" isLoading={busy === 'remove'} disabled={busy !== null} loadingText="Removing..." onClick={() => run('remove', remove)}>
                    Remove from shelf
                </LoadingButton>
            </div>
        </form>
    );
};

export const ShelfSelector = ({ bookId, entry, onBeforeSave, onUpdate }) => {
    const [shelves, setShelves] = useState([]);
    const [choice, setChoice] = useState(null);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const queue = useRef(Promise.resolve());

    useEffect(() => {
        api.get('shelves')
            .then((res) => setShelves(arrangeShelves(res.data)))
            .catch(() => setError('Your shelves could not be loaded. Please try again later.'));
    }, []);

    const attempt = async (action, success, failure) => {
        setError('');
        setMessage('');
        try {
            await action();
            await onUpdate().catch(() => {});
            setMessage(success);
        } catch {
            setError(failure);
        } finally {
            setChoice(null);
        }
    };

    const saveTo = (slug, { mediaType, startDate, finishedDate }) => attempt(async () => {
        await onBeforeSave();
        await api.post('user-books', {
            bookId,
            shelfId: shelves.find((shelf) => shelf.slug === slug).shelf_id,
            mediaType: mediaType || null,
            startDate: (hasStarted(slug) && startDate) || null,
            finishedDate: (hasFinished(slug) && finishedDate) || null,
        });
    }, 'Saved.', 'That could not be saved. Please try again.');

    const changeShelf = (slug) => {
        setChoice(slug);
        queue.current = queue.current.then(() => saveTo(slug, {
            mediaType: entry?.media_type,
            startDate: toDay(entry?.start_date),
            finishedDate: toDay(entry?.finished_date),
        }));
    };

    const remove = () => attempt(() => api.delete(`user-books/${bookId}`), 'Removed from your shelf.', 'That could not be removed. Please try again.');

    return (
        <div className="shelf-picker">
            <Field id="shelf" label="Shelf" as="select" value={choice ?? entry?.shelfSlug ?? ''} disabled={shelves.length === 0} onChange={(event) => changeShelf(event.target.value)}>
                <option value="" disabled>Add to a shelf</option>
                {shelves.map((shelf) => <option key={shelf.slug} value={shelf.slug}>{shelf.name}</option>)}
            </Field>
            <FormMessage error={error} success={message} />
            {entry && shelves.length > 0 && (
                <details>
                    <summary>{hasStarted(entry.shelfSlug) ? 'Dates and format' : 'More options'}</summary>
                    <ReadingDetails
                        key={`${entry.shelfSlug} ${entry.updated_at}`}
                        entry={entry}
                        onSave={(details) => saveTo(entry.shelfSlug, details)}
                        onRemove={remove}
                    />
                </details>
            )}
        </div>
    );
};
