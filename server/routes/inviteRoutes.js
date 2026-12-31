const express = require('express');
const router = express.Router();
const inviteController = require('../controllers/inviteController');
const auth = require('../middleware/auth');
const { inviteLimiter, inviteResetLimiter } = require('../middleware/rateLimits');

router.get('/mine', auth, inviteController.getMyInvite);
router.post('/mine/reset', auth, inviteResetLimiter, inviteController.resetMyInvite);
router.get('/:code', auth, inviteLimiter, inviteController.getInvite);
router.post('/:code/accept', auth, inviteLimiter, inviteController.acceptInvite);

module.exports = router;
