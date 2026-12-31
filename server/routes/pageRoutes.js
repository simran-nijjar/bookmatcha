const express = require('express');
const router = express.Router();
const pageController = require('../controllers/pageController');

router.get('/sitemap', pageController.getSitemap);
router.get('/books/:bookId', pageController.getBookPage);
router.get('/books/:bookId/similar', pageController.getSimilarPage);

module.exports = router;
