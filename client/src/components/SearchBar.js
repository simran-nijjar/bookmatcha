import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import '../styles.css'

// This file handles the users query in the search bar

export default function SearchBar() {
    const navigate = useNavigate();
    const { pathname, search } = useLocation();
    const [query, setQuery] = useState('');

    useEffect(() => {
        if (pathname === '/search') {
            setQuery(new URLSearchParams(search).get('q') || '');
        }
    }, [pathname, search]);

    // Navigates to book results page
    const handleSearch = (event) => {
        event.preventDefault();
        const trimmedQuery = query.trim();
        if (trimmedQuery) {
            navigate(`/search?${new URLSearchParams({ q: trimmedQuery })}`);
        }
    };

    return (
        <form className="d-flex form-inline my-2 my-lg-0 theme-custom" onSubmit={handleSearch}>
        <input  className="form-control me-sm-2 text-custom" type="search" placeholder="Search Books" aria-label="Search" maxLength={200} value={query} onChange={(event) => setQuery(event.target.value)} />
      <button className="btn btn-outline-light theme-custom" type="submit">Search</button>
    </form>
    )
}
