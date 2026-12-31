const express = require('express');
const router = express.Router();
const pageController = require('../controllers/pageController');
const inviteController = require('../controllers/inviteController');
const { inviteLimiter } = require('../middleware/rateLimits');

router.get('/sitemap', pageController.getSitemap);
router.get('/books/:bookId', pageController.getBookPage);
router.get('/books/:bookId/similar', pageController.getSimilarPage);
router.get('/invites/:code', inviteLimiter, inviteController.getPublicInvite);

module.exports = router;
