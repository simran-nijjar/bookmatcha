const express = require('express');
const router = express.Router();
const recommendationController = require('../controllers/recommendationController');
const hiddenController = require('../controllers/hiddenRecommendationController');
const auth = require('../middleware/auth');
const { searchLimiter } = require('../middleware/rateLimits');

router.get('/', auth, searchLimiter, recommendationController.getRecommendations);
router.get('/hidden', auth, hiddenController.getHidden);
router.put('/hidden/:bookId', auth, hiddenController.hideBook);
router.delete('/hidden/:bookId', auth, hiddenController.showBook);

module.exports = router;
