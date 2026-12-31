const express = require('express');
const router = express.Router();
const importController = require('../controllers/importController');
const auth = require('../middleware/auth');
const { importLimiter } = require('../middleware/rateLimits');

const readBooks = express.json({ type: 'application/vnd.bookmatcha.import+json', limit: '5mb' });

router.get('/current', auth, importController.getCurrentImport);
router.post('/', auth, importLimiter, readBooks, importController.startImport);
router.post('/:id/stop', auth, importController.stopImport);
router.post('/:id/undo', auth, importController.undoImport);
router.post('/:id/seen', auth, importController.markSeen);
router.post('/:id/books/:rowId', auth, importController.matchBook);

module.exports = router;
