const express = require('express');
const router = express.Router();
const { searchLimiter } = require('../middleware/rateLimits');
const { searchVolumes, getVolume, isMissingVolume } = require('../utils/googleBooks');
const { isValidBookId } = require('../utils/validation');

const maxResults = 20;
const maxQueryLength = 200;
const maxStartIndex = 1000;

router.use(searchLimiter);

router.get('/search', async (req, res) => {
    const { query } = req.query;
    const startIndex = Number(req.query.startIndex ?? 0);

    if (!query) {
         return res.status(400).json({ message: "Query is required" });
    }

    if (typeof query !== 'string' || query.length > maxQueryLength) {
        return res.status(400).json({ message: "Invalid query" });
    }

    if (!Number.isInteger(startIndex) || startIndex < 0 || startIndex > maxStartIndex) {
        return res.status(400).json({ message: "Invalid startIndex" });
    }

    try {
        const words = query.trim().split(/\s+/);
        let searchQueries = [];

        const isAuthorGuess = words.length === 2 && words.every(w => /^[A-Z]/.test(w));

        if (isAuthorGuess) {
            searchQueries.push(`inauthor:"${query}"`);
        }

        searchQueries.push(`intitle:"${query}"`);

        const allResults = [];
        let hasFullPage = false;
        for (const q of searchQueries) {
            const volumes = await searchVolumes(q, startIndex, maxResults);
            allResults.push(...volumes);
            if (volumes.length === maxResults) hasFullPage = true;
        }

        const seen = new Set();
        const uniqueResults = allResults.filter(item => {
            if (seen.has(item.id)) return false;
            seen.add(item.id);
            return true;
        });

        const hasMore = hasFullPage && startIndex + maxResults <= maxStartIndex;

        res.json({ totalItems: uniqueResults.length, items: uniqueResults, hasMore });
    } catch (error) {
        res.status(500).json({ message: "Failed to fetch books" });
    }
});

router.get('/books/:bookId', async (req, res) => {
    const { bookId } = req.params;

    if (!isValidBookId(bookId)) {
        return res.status(400).json({ message: "Invalid bookId" });
    }

    try {
        res.json(await getVolume(bookId));
    } catch (error) {
        if (isMissingVolume(bookId, error)) {
            return res.status(404).json({ message: "Book not found" });
        }
        res.status(500).json({ message: "Failed to fetch book details" });
    }
});

module.exports = router;