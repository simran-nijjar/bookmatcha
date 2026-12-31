import { Link } from 'react-router';
import { FormMessage } from './FormMessage';
import { LoadingButton } from './LoadingButton';

export const ImportProgress = ({ bookImport, isStopping, error, onStop }) => {
    const { status, processed, total, now } = bookImport;
    const percent = Math.floor((processed / total) * 100);

    return (
        <>
            <div className="import-progress">
                <p><strong>{processed} of {total} books</strong><span>{percent}%</span></p>
                <div role="progressbar" aria-label="Books checked" aria-valuemin={0} aria-valuemax={total} aria-valuenow={processed} aria-valuetext={`${processed} of ${total} books`}>
                    <span style={{ width: `${percent}%` }} />
                </div>
                {status === 'paused'
                    ? <p role="status">Taking a break. We can only look up so many books a day, so we’ll carry on by ourselves later. Everything added so far is on your shelves.</p>
                    : now && <p>Adding {now}</p>}
            </div>
            <p>You can leave this page. We’ll keep going and let you know when it’s done.</p>
            <FormMessage error={error} />
            <div className="import-actions">
                <Link to="/shelf" className="button button-secondary">Go to my bookshelf</Link>
                <LoadingButton className="text-button" isLoading={isStopping} loadingText="Stopping..." onClick={onStop}>Stop import</LoadingButton>
            </div>
        </>
    );
};
