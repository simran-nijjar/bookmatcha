const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const twoFactorController = require('../controllers/twoFactorController');
const auth = require('../middleware/auth');
const { loginLimiter, passwordLimiter, emailLimiter, registerLimiter, codeLimiter, codeEmailLimiter } = require('../middleware/rateLimits');

router.post('/', registerLimiter, userController.register);
router.post('/login', loginLimiter, userController.login);
router.post('/login/verify', codeLimiter, twoFactorController.verifyLoginCode);
router.post('/login/resend', codeEmailLimiter, twoFactorController.resendLoginCode);
router.post('/request-password-reset', emailLimiter, userController.requestPasswordReset);
router.post('/reset-password', passwordLimiter, userController.resetPassword);

router.post('/validate-password', auth, passwordLimiter, userController.validatePassword);
router.put('/password', auth, passwordLimiter, userController.updatePassword);
router.get('/userid', auth, userController.getUserInformation);
router.put('/userid', auth, userController.updateUserInformation);
router.post('/logout', userController.logout);
router.post('/verify-email', userController.verifyEmail);
router.post('/resend-verification', emailLimiter, userController.resendVerification);

router.post('/refresh-token', userController.refreshToken);

module.exports = router;
