const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const twoFactorController = require('../controllers/twoFactorController');
const pictureController = require('../controllers/pictureController');
const auth = require('../middleware/auth');
const { skipVisitors } = auth;
const { loginLimiter, passwordLimiter, emailLimiter, registerLimiter, codeLimiter, codeEmailLimiter, pictureLimiter } = require('../middleware/rateLimits');

router.post('/', registerLimiter, userController.register);
router.post('/login', loginLimiter, userController.login);
router.post('/login/verify', codeLimiter, twoFactorController.verifyLoginCode);
router.post('/login/resend', codeEmailLimiter, twoFactorController.resendLoginCode);
router.post('/request-password-reset', emailLimiter, userController.requestPasswordReset);
router.post('/reset-password', passwordLimiter, userController.resetPassword);

router.post('/validate-password', auth, passwordLimiter, userController.validatePassword);
router.put('/password', auth, passwordLimiter, userController.updatePassword);
router.get('/userid', skipVisitors, auth, userController.getUserInformation);
router.put('/userid', auth, userController.updateUserInformation);
router.get('/picture', auth, pictureController.getMyPicture);
router.put('/picture', auth, pictureLimiter, express.raw({ type: 'image/jpeg', limit: '100kb' }), pictureController.saveMyPicture);
router.delete('/picture', auth, pictureLimiter, pictureController.deleteMyPicture);
router.post('/logout', userController.logout);
router.post('/verify-email', userController.verifyEmail);
router.post('/resend-verification', emailLimiter, userController.resendVerification);

router.post('/refresh-token', userController.refreshToken);

module.exports = router;
