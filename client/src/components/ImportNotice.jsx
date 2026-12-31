import { Link, useLocation } from 'react-router';
import { countOf } from '../utils/format';

export const ImportNotice = ({ bookImport, markSeen }) => {
    const { pathname } = useLocation();
    const isShown = bookImport?.status === 'done' && !bookImport.isSeen && pathname !== '/import';

    return (
        <div role="status">
            {isShown && (
                <div className="import-notice">
                    <p>Your import is done. {countOf(bookImport.added, 'book')} added.</p>
                    <div>
                        <Link to="/import">See how it went</Link>
                        <button type="button" className="text-button" onClick={markSeen}>Dismiss</button>
                    </div>
                </div>
            )}
        </div>
    );
};
