const express = require('express');
const router = express.Router();
const recommendationController = require('../controllers/recommendationController');
const auth = require('../middleware/auth');
const { searchLimiter } = require('../middleware/rateLimits');

router.get('/', auth, searchLimiter, recommendationController.getRecommendations);

module.exports = router;
