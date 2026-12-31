const express = require('express');
const router = express.Router();
const readerController = require('../controllers/readerController');
const auth = require('../middleware/auth');

router.get('/:username', auth, readerController.getReader);
router.get('/:username/picture', auth, readerController.getPicture);
router.get('/:username/books', auth, readerController.getBooks);
router.get('/:username/reviews', auth, readerController.getReviews);

module.exports = router;
