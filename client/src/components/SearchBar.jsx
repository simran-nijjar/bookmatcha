import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { SearchIcon } from './Icons';

export default function SearchBar() {
    const navigate = useNavigate();
    const { pathname, search } = useLocation();
    const [query, setQuery] = useState('');

    useEffect(() => {
        setQuery(pathname === '/search' ? new URLSearchParams(search).get('q') || '' : '');
    }, [pathname, search]);

    const handleSearch = (event) => {
        event.preventDefault();
        const trimmedQuery = query.trim();
        if (trimmedQuery) {
            navigate(`/search?${new URLSearchParams({ q: trimmedQuery })}`);
        }
    };

    return (
        <form className="search" role="search" onSubmit={handleSearch}>
            <label>
                <SearchIcon />
                <input
                    type="search"
                    aria-label="Search books"
                    placeholder="Search by title or author"
                    enterKeyHint="search"
                    maxLength={200}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                />
            </label>
        </form>
    );
}
