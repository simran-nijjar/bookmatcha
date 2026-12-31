const express = require('express');
const router = express.Router();
const friendController = require('../controllers/friendController');
const activityController = require('../controllers/activityController');
const auth = require('../middleware/auth');
const { friendRequestLimiter } = require('../middleware/rateLimits');

router.get('/', auth, friendController.getFriends);
router.get('/activity', auth, activityController.getActivity);
router.post('/seen', auth, friendController.markFriendsSeen);
router.post('/requests', auth, friendRequestLimiter, friendController.sendRequest);
router.put('/requests/:username', auth, friendController.acceptRequest);
router.delete('/requests/:username', auth, friendController.removeRequest);
router.delete('/:username', auth, friendController.removeFriend);

module.exports = router;
