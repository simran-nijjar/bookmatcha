import { useEffect, useRef, useState } from 'react';
import { FormMessage } from './FormMessage';

const FORMATS = [
    { value: 'print', label: 'Print' },
    { value: 'ebook', label: 'E-book' },
    { value: 'audiobook', label: 'Audiobook' },
];
const SAVE_DELAY_MS = 500;
const SAVED_MESSAGE_MS = 2000;
const EARLIEST_DAY = '1900-01-01';
const LATEST_DAY = '9999-12-31';
const ORDER_ERROR = 'Finished can’t be before Started.';

const isOutOfOrder = ({ startDate, finishedDate }) => Boolean(startDate && finishedDate && finishedDate < startDate);

export const ReadingDetails = ({ entry, hasFinished, onSave }) => {
    const [dates, setDates] = useState({ startDate: entry.startDate, finishedDate: entry.finishedDate });
    const [error, setError] = useState(hasFinished && isOutOfOrder(entry) ? ORDER_ERROR : '');
    const [isSaved, setIsSaved] = useState(false);
    const saveTimer = useRef(null);
    const messageTimer = useRef(null);
    const saveNow = useRef(null);
    const incomplete = useRef(null);

    useEffect(() => () => {
        clearTimeout(messageTimer.current);
        saveNow.current?.();
    }, []);

    const save = async (changes) => {
        setError('');
        setIsSaved(false);
        const { error: saveError } = await onSave(changes);
        if (saveError) {
            setError(saveError);
            return false;
        }
        setIsSaved(true);
        clearTimeout(messageTimer.current);
        messageTimer.current = setTimeout(() => setIsSaved(false), SAVED_MESSAGE_MS);
        return true;
    };

    const changeDate = (name, { value, validity }) => {
        const changed = { ...dates, [name]: value || null };
        setDates(changed);
        clearTimeout(saveTimer.current);
        saveNow.current = null;
        incomplete.current = validity.badInput || (value && (value < EARLIEST_DAY || value.length > LATEST_DAY.length)) ? name : null;
        if (incomplete.current) return;

        saveNow.current = async () => {
            clearTimeout(saveTimer.current);
            saveNow.current = null;
            if (hasFinished && isOutOfOrder(changed)) {
                setIsSaved(false);
                setError(ORDER_ERROR);
                return;
            }
            const isDone = await save(hasFinished ? changed : { startDate: changed.startDate });
            if (!isDone) setDates({ startDate: entry.startDate, finishedDate: entry.finishedDate });
        };
        saveTimer.current = setTimeout(() => saveNow.current?.(), SAVE_DELAY_MS);
    };

    const leaveDate = () => {
        saveNow.current?.();
        const name = incomplete.current;
        incomplete.current = null;
        if (name) setDates((current) => ({ ...current, [name]: entry[name] }));
    };

    const dateField = (name, label, limits) => (
        <div className="detail-row">
            <label htmlFor={name}>{label}</label>
            <input
                id={name}
                type="date"
                value={dates[name] ?? ''}
                aria-invalid={error === ORDER_ERROR}
                aria-describedby="details-status"
                onChange={(event) => changeDate(name, event.target)}
                onBlur={leaveDate}
                {...limits}
            />
        </div>
    );

    return (
        <div className="reading-details">
            {dateField('startDate', 'Started', { max: (hasFinished && dates.finishedDate) || LATEST_DAY })}
            {hasFinished && dateField('finishedDate', 'Finished', { min: dates.startDate ?? undefined, max: LATEST_DAY })}
            <div className="detail-row">
                <label htmlFor="mediaType">Format</label>
                <select id="mediaType" value={entry.mediaType ?? ''} onChange={(event) => save({ mediaType: event.target.value || null })}>
                    <option value="">Not set</option>
                    {FORMATS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
            </div>
            <div id="details-status" className="details-status">
                <span className="success-text" role="status">{isSaved && 'Saved'}</span>
                <FormMessage error={error} />
            </div>
        </div>
    );
};
