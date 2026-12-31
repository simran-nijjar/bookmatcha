import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { countOf } from '../utils/format';
import { FindBook } from './FindBook';
import { FormMessage } from './FormMessage';

export const ImportFinished = ({ bookImport, onChange, onStartOver, children }) => {
    const { id, missing } = bookImport;
    const [open, setOpen] = useState(null);
    const [found, setFound] = useState('');
    const heading = useRef(null);
    const buttons = useRef({});

    const handleFound = (book, { status, title }) => {
        setOpen(null);
        setFound(status === 'added' ? `${title} was added.` : `${title} was already on your shelves.`);
        onChange({
            ...bookImport,
            added: bookImport.added + (status === 'added' ? 1 : 0),
            existing: bookImport.existing + (status === 'existing' ? 1 : 0),
            missing: missing.filter((other) => other.id !== book.id),
        });
        heading.current?.focus({ preventScroll: true });
    };

    const handleClose = (rowId) => {
        setOpen(null);
        setTimeout(() => buttons.current[rowId]?.focus());
    };

    return (
        <>
            <div className="import-actions">
                <Link to="/shelf" className="button">See my bookshelf</Link>
                <Link to="/recommendations" className="button button-secondary">See new recommendations</Link>
            </div>
            {(missing.length > 0 || found) && (
                <section className="import-divided import-missing">
                    <h2 ref={heading} tabIndex={-1}>{missing.length > 0 ? `${countOf(missing.length, 'book')} we couldn’t find` : 'All of your books are here'}</h2>
                    {missing.length > 0 && <p className="muted">Search for the right one, and we’ll keep its shelf, rating, and dates.</p>}
                    <FormMessage success={found} />
                    <ul>
                        {missing.map((book) => (
                            <li key={book.id}>
                                <div className="import-row">
                                    <div><strong>{book.title}</strong>{book.author && <p className="muted">{book.author}</p>}</div>
                                    {open !== book.id && <button ref={(element) => { buttons.current[book.id] = element; }} type="button" className="button button-secondary" aria-label={`Find ${book.title}`} onClick={() => { setFound(''); setOpen(book.id); }}>Find book</button>}
                                </div>
                                {open === book.id && <FindBook importId={id} book={book} onFound={handleFound} onClose={() => handleClose(book.id)} />}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            <div className="import-divided import-undo">
                <span className="muted">Imported the wrong file?</span>
                {children}
                <button type="button" className="text-button" onClick={onStartOver}>Import another file</button>
            </div>
        </>
    );
};
