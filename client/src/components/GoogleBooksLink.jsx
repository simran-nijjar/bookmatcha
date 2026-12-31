const PREVIEWS = ['PARTIAL', 'ALL_PAGES'];

export const GoogleBooksLink = ({ bookId, title, viewability }) => {
    const link = `https://books.google.com/books?id=${encodeURIComponent(bookId)}`;
    const hasPreview = PREVIEWS.includes(viewability);

    return (
        <a className="google-link" href={hasPreview ? `${link}&printsec=frontcover` : link} target="_blank" rel="noreferrer">
            {hasPreview
                ? <img src="/google/google-preview.png" alt={`Google Preview of ${title}`} width="88" height="31" />
                : 'View on Google Books'}
        </a>
    );
};
