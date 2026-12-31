import { useRef, useState } from 'react';
import { readLibraryFile } from '../utils/libraryFile';
import { ExternalIcon, UploadIcon } from './Icons';

export const ImportStart = ({ onLibrary }) => {
    const input = useRef(null);
    const [wrongFile, setWrongFile] = useState('');
    const [isOver, setIsOver] = useState(false);

    const readFile = async (file) => {
        if (!file) return;
        setWrongFile('');
        const library = await readLibraryFile(file).catch(() => null);
        if (library) onLibrary(library);
        else setWrongFile(file.name);
    };

    const handleChoose = (event) => {
        const [file] = event.target.files;
        readFile(file);
        event.target.value = '';
    };

    const handleDrop = (event) => {
        event.preventDefault();
        setIsOver(false);
        readFile(event.dataTransfer.files[0]);
    };

    return (
        <>
            <section>
                <h2>1. Download your file from Goodreads</h2>
                <ol>
                    <li>Open Goodreads in a web browser and log in. The app can’t export.</li>
                    <li>Go to <strong>My Books</strong>. Under <strong>Tools</strong> on the left, choose <strong>Import and export</strong>.</li>
                    <li>Click <strong>Export Library</strong> and wait for a link that says <strong>Your export from</strong> and the date. It can take a few minutes.</li>
                    <li>Click that link to download the file. Don’t open or edit it.</li>
                </ol>
                <a className="button button-secondary" href="https://www.goodreads.com/review/import" target="_blank" rel="noreferrer">Open the Goodreads export page<ExternalIcon /></a>
            </section>
            <section className="import-divided">
                <h2>2. Add the file here</h2>
                <div role="alert">
                    {wrongFile && <p className="import-error"><strong>We couldn’t read {wrongFile}.</strong> Choose the .csv file you downloaded from Goodreads. It’s usually called goodreads_library_export.csv.</p>}
                </div>
                <div
                    className={isOver ? 'import-drop import-drop-over' : 'import-drop'}
                    onDragOver={(event) => { event.preventDefault(); setIsOver(true); }}
                    onDragLeave={() => setIsOver(false)}
                    onDrop={handleDrop}
                >
                    <UploadIcon />
                    <p>Drop your file here, or</p>
                    <input ref={input} type="file" accept=".csv,text/csv" aria-label="Goodreads file" hidden onChange={handleChoose} />
                    <button type="button" className="button" onClick={() => input.current.click()}>Choose file</button>
                    <p className="muted">You’ll check everything before it’s added.</p>
                </div>
            </section>
            <p className="muted import-small">bookmatcha isn’t affiliated with or endorsed by Goodreads.</p>
        </>
    );
};
