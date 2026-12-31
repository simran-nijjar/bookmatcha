const express = require('express');
const router = express.Router();
const friendController = require('../controllers/friendController');
const auth = require('../middleware/auth');

router.get('/', auth, friendController.getBlocks);
router.post('/', auth, friendController.addBlock);
router.delete('/:username', auth, friendController.removeBlock);

module.exports = router;
