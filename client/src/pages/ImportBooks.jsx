import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import api from '../api/api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FormMessage } from '../components/FormMessage';
import { BackIcon } from '../components/Icons';
import { ImportFinished } from '../components/ImportFinished';
import { ImportProgress } from '../components/ImportProgress';
import { ImportReview } from '../components/ImportReview';
import { ImportStart } from '../components/ImportStart';
import { LoadingButton } from '../components/LoadingButton';
import { isActive } from '../components/useBookImport';
import { useBusy } from '../components/useBusy';
import { usePageTitle } from '../components/usePageTitle';
import { SHELVES } from '../constants/shelves';
import { countOf } from '../utils/format';

const IMPORT_TYPE = 'application/vnd.bookmatcha.import+json';
const FIRST_CHOICES = { shelves: SHELVES.map(({ slug }) => slug), ratings: true, reviews: false };

const describeResult = ({ added, existing }) => [
    `${countOf(added, 'book')} added.`,
    existing > 0 && `${existing} ${existing === 1 ? 'was' : 'were'} already on your shelves.`,
].filter(Boolean).join(' ');

export const ImportBooks = ({ bookImport, hasFailed, showImport, loadImport, markSeen }) => {
    const { busy, run } = useBusy();
    const [library, setLibrary] = useState(null);
    const [startedId, setStartedId] = useState(null);
    const [choices, setChoices] = useState(FIRST_CHOICES);
    const [isStartingOver, setIsStartingOver] = useState(false);
    const [isConfirming, setIsConfirming] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const heading = useRef(null);
    usePageTitle('Import from Goodreads');

    const isDone = bookImport?.status === 'done';
    const step = bookImport === undefined ? 'loading'
        : isActive(bookImport) ? 'progress'
            : library && !(isDone && bookImport.id === startedId) ? 'review'
                : isDone && !isStartingOver ? 'finished' : 'start';
    const lastStep = useRef(step);

    useEffect(() => {
        if (lastStep.current !== step && lastStep.current !== 'loading') {
            heading.current?.focus({ preventScroll: true });
            window.scrollTo(0, 0);
        }
        lastStep.current = step;
    }, [step]);

    const isUnseen = step === 'finished' && !bookImport.isSeen;
    useEffect(() => {
        if (isUnseen) markSeen();
    }, [isUnseen, markSeen]);

    const clearMessages = () => {
        setError('');
        setSuccess('');
    };

    const handleLibrary = (newLibrary) => {
        clearMessages();
        setChoices(FIRST_CHOICES);
        setStartedId(null);
        setLibrary(newLibrary);
    };

    const startImport = (books) => run('start', async () => {
        clearMessages();
        try {
            const { data } = await api.post('imports', JSON.stringify({ books }), { headers: { 'Content-Type': IMPORT_TYPE } });
            setStartedId(data.id);
            setIsStartingOver(false);
            showImport(data);
        } catch (err) {
            const status = err.response?.status;
            if (status === 409) await loadImport();
            else {
                setError(status === 413 ? 'That’s too much to send at once. Untick a shelf or your reviews and try again.'
                    : err.response?.data?.message || 'Your import could not be started. Please try again later.');
            }
        }
    });

    const stopImport = () => run('stop', async () => {
        clearMessages();
        try {
            const { data } = await api.post(`imports/${bookImport.id}/stop`);
            showImport(data);
        } catch {
            setError('Your import could not be stopped. Please try again.');
        }
    });

    const undoImport = () => run('undo', async () => {
        clearMessages();
        try {
            const { data } = await api.post(`imports/${bookImport.id}/undo`);
            setLibrary(null);
            showImport(null);
            setSuccess(`Your import was undone. ${countOf(data.removed, 'book')} removed.`);
        } catch {
            setError('Your import could not be undone. Please try again later.');
        }
    });

    const undoButton = <LoadingButton className="text-button" isLoading={busy === 'undo'} disabled={busy !== null} loadingText="Undoing..." onClick={() => setIsConfirming(true)}>Undo this import</LoadingButton>;

    const headings = {
        loading: ['Import from Goodreads'],
        start: ['Import from Goodreads', 'Bring your shelves, ratings, and finish dates with you. It can take a couple of minutes.'],
        review: [`We found ${countOf(library?.books.length ?? 0, 'book')}`, 'Choose what to add to your bookshelf.'],
        progress: ['Adding your books', 'This can take a few minutes for a big library.'],
        finished: ['Your books are here', isDone && describeResult(bookImport)],
    };
    const [title, text] = headings[step];

    return (
        <main className="page import-page">
            <div className="page-heading">
                <Link to="/shelf" className="back-link"><BackIcon />Bookshelf</Link>
                <h1 ref={heading} tabIndex={-1}>{title}</h1>
                {text && <p className="muted">{text}</p>}
            </div>
            {['start', 'finished'].includes(step) && <FormMessage error={error} success={success} />}
            {['start', 'review'].includes(step) && bookImport?.status === 'stopped' && (
                <div className="import-stopped" role="status">
                    <p>Your import was stopped. {describeResult(bookImport)}</p>
                    {bookImport.added > 0 && undoButton}
                </div>
            )}
            {step === 'loading' && (hasFailed
                ? <p className="error-text" role="alert">This page could not be loaded. Please try again later.</p>
                : <p className="muted text-loading" role="status">Loading...</p>)}
            {step === 'start' && <ImportStart onLibrary={handleLibrary} />}
            {step === 'review' && <ImportReview library={library} choices={choices} isStarting={busy === 'start'} error={error} onChange={setChoices} onImport={startImport} onDifferentFile={() => { clearMessages(); setIsStartingOver(true); setLibrary(null); }} />}
            {step === 'progress' && <ImportProgress bookImport={bookImport} isStopping={busy === 'stop'} error={error} onStop={stopImport} />}
            {step === 'finished' && <ImportFinished bookImport={bookImport} onChange={showImport} onStartOver={() => { clearMessages(); setLibrary(null); setIsStartingOver(true); }}>{undoButton}</ImportFinished>}
            {isConfirming && <ConfirmDialog question="Undo this import? The books, ratings, and reviews it added will be removed. Anything you’ve changed since then stays." confirmLabel="Undo import" onConfirm={undoImport} onClose={() => setIsConfirming(false)} />}
        </main>
    );
};
