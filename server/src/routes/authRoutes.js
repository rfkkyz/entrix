import { Router } from 'express';
import { body } from 'express-validator';
import passport from 'passport';
import * as authController from '../controllers/authController.js';
import { authenticate, optionalAuthenticate } from '../middlewares/authenticate.js';
import { validateRequest } from '../middlewares/validate.js';
import { authRateLimiter } from '../middlewares/rateLimiter.js';
import { isGoogleOAuthEnabled } from '../config/passport.js';
import { issueSessionTokens } from '../services/authService.js';
import { setAuthCookies } from '../utils/jwt.js';
import { env } from '../config/env.js';

const router = Router();

router.post(
  '/register',
  authRateLimiter,
  [
    body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Nama minimal 2 karakter.'),
    body('email').isEmail().withMessage('Format email tidak valid.'),
    body('password').isLength({ min: 8 }).withMessage('Kata sandi minimal 8 karakter.'),
    body('phone').optional({ nullable: true }).isLength({ min: 8, max: 25 }).withMessage('Nomor HP tidak valid.'),
  ],
  validateRequest,
  authController.registerBuyer
);

router.post(
  '/register-organizer',
  authRateLimiter,
  [
    body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Nama pemilik wajib diisi.'),
    body('email').isEmail().withMessage('Format email tidak valid.'),
    body('password').isLength({ min: 8 }).withMessage('Kata sandi minimal 8 karakter.'),
    body('organizationName').trim().isLength({ min: 3, max: 150 }).withMessage('Nama organisasi minimal 3 karakter.'),
    body('organizationSlug')
      .trim()
      .isLength({ min: 3, max: 80 })
      .matches(/^[a-z0-9-]+$/i)
      .withMessage('Slug organisasi hanya boleh berisi huruf, angka, dan tanda hubung (-).'),
  ],
  validateRequest,
  authController.registerOrganizer
);

router.post(
  '/login',
  authRateLimiter,
  [
    body('email').isEmail().withMessage('Format email tidak valid.'),
    body('password').notEmpty().withMessage('Kata sandi wajib diisi.'),
  ],
  validateRequest,
  authController.login
);

router.post('/refresh', authController.refresh);
router.post('/logout', optionalAuthenticate, authController.logout);
router.get('/me', authenticate, authController.me);

router.post(
  '/forgot-password',
  authRateLimiter,
  [body('email').isEmail().withMessage('Format email tidak valid.')],
  validateRequest,
  authController.forgotPassword
);
router.post(
  '/reset-password',
  authRateLimiter,
  [
    body('email').isEmail().withMessage('Format email tidak valid.'),
    body('token').trim().notEmpty().withMessage('Token wajib diisi.'),
    body('newPassword').isLength({ min: 8 }).withMessage('Kata sandi minimal 8 karakter.'),
  ],
  validateRequest,
  authController.resetPassword
);
router.post(
  '/change-password',
  authenticate,
  [
    body('oldPassword').notEmpty().withMessage('Kata sandi lama wajib diisi.'),
    body('newPassword').isLength({ min: 8 }).withMessage('Kata sandi baru minimal 8 karakter.'),
  ],
  validateRequest,
  authController.changePassword
);
router.get('/sessions', authenticate, authController.listSessions);
router.post('/logout-all', authenticate, authController.logoutAll);
router.get('/login-history', authenticate, authController.loginHistory);
router.post('/api-key', authenticate, authController.generateApiKey);
router.delete('/api-key', authenticate, authController.revokeApiKey);
router.patch('/preferences', authenticate, authController.updatePreferences);
router.post('/privacy-accept', authenticate, authController.acceptPrivacy);
router.get('/my-data-export', authenticate, authController.exportPersonalData);
router.post('/anonymize', authenticate, authController.anonymizeAccount);

router.post(
  '/otp/request',
  authRateLimiter,
  [
    body('identifier').trim().notEmpty().withMessage('Email atau nomor WhatsApp wajib diisi.'),
    body('channel').optional().isIn(['email', 'whatsapp']).withMessage('Channel OTP harus email atau whatsapp.'),
  ],
  validateRequest,
  authController.requestOtp
);

router.post(
  '/otp/verify',
  authRateLimiter,
  [
    body('identifier').trim().notEmpty().withMessage('Email atau nomor WhatsApp wajib diisi.'),
    body('code').trim().isLength({ min: 6, max: 6 }).withMessage('Kode OTP harus 6 digit.'),
  ],
  validateRequest,
  authController.verifyOtp
);

// Kerangka Google OAuth 2.0 (aktif bila GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET diisi)
router.get('/google', (req, res, next) => {
  if (!isGoogleOAuthEnabled()) {
    return res.status(501).json({
      success: false,
      message: 'Login Google belum dikonfigurasi di .env (GOOGLE_CLIENT_ID/SECRET kosong).',
    });
  }
  return passport.authenticate('google', { scope: ['profile', 'email'], session: false })(
    req,
    res,
    next
  );
});

router.get('/google/callback', (req, res, next) => {
  if (!isGoogleOAuthEnabled()) {
    return res.redirect(`${env.clientUrl}/login?error=google_not_configured`);
  }
  return passport.authenticate('google', { session: false }, async (err, user) => {
    if (err || !user) {
      return res.redirect(`${env.clientUrl}/login?error=google_auth_failed`);
    }
    const result = await issueSessionTokens(user.id, req);
    setAuthCookies(res, result.accessToken, result.refreshToken);
    return res.redirect(`${env.clientUrl}/`);
  })(req, res, next);
});

export default router;
