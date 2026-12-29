import api from '../api/api';

// This file contains methods used to search for books

// Each page will show 20 results
const maxResults = 20;

// This method fetches the results from Google Books that matches the user's query
export const fetchResults = async (query, page = 1) => {
    const res = await api.get('google-books/search', {
        params: { query, startIndex: (page - 1) * maxResults }
    });
    return res.data;
};
