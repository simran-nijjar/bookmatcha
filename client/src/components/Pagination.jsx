export const Pagination = ({ page, hasMore, onChange }) => (page > 1 || hasMore) && (
    <nav className="pagination" aria-label="Pages">
        <button type="button" className="button button-secondary" onClick={() => onChange(page - 1)} disabled={page === 1}>Previous</button>
        <button type="button" className="button button-secondary" onClick={() => onChange(page + 1)} disabled={!hasMore}>Next</button>
    </nav>
);
