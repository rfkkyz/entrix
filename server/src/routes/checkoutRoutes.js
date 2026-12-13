import { Router } from 'express';
import { body } from 'express-validator';
import * as checkoutController from '../controllers/checkoutController.js';
import { optionalAuthenticate } from '../middlewares/authenticate.js';
import { validateRequest } from '../middlewares/validate.js';
import { authRateLimiter } from '../middlewares/rateLimiter.js';

const router = Router();

router.post(
  '/quote',
  optionalAuthenticate,
  [
    body('event_slug').trim().notEmpty().withMessage('Slug event wajib diisi.'),
    body('items').isArray({ min: 1 }).withMessage('Pilih minimal 1 kategori tiket.'),
  ],
  validateRequest,
  checkoutController.quoteCheckout
);

router.post(
  '/orders',
  authRateLimiter,
  optionalAuthenticate,
  [
    body('event_slug').trim().notEmpty().withMessage('Slug event wajib diisi.'),
    body('items').isArray({ min: 1 }).withMessage('Pilih minimal 1 kategori tiket.'),
    body('buyer.name').trim().isLength({ min: 2 }).withMessage('Nama pemesan wajib diisi.'),
    body('buyer.email').isEmail().withMessage('Email pemesan tidak valid.'),
    body('buyer.phone').trim().isLength({ min: 8 }).withMessage('Nomor WhatsApp/HP wajib diisi.'),
    body('payment_method')
      .optional()
      .isIn([
        'qris',
        'va_bca',
        'va_bni',
        'va_bri',
        'va_mandiri',
        'gopay',
        'ovo',
        'dana',
        'shopeepay',
        'credit_card',
      ])
      .withMessage('Metode pembayaran tidak valid.'),
  ],
  validateRequest,
  checkoutController.createOrder
);

router.get('/orders/:orderNumber', optionalAuthenticate, checkoutController.getOrder);

router.post(
  '/lookup',
  authRateLimiter,
  [
    body('order_number').trim().notEmpty().withMessage('Nomor pesanan wajib diisi.'),
    body('email').isEmail().withMessage('Format email tidak valid.'),
  ],
  validateRequest,
  checkoutController.lookupGuestOrder
);

router.post(
  '/orders/:orderNumber/simulate-pay',
  optionalAuthenticate,
  checkoutController.simulateSandboxPayment
);

export default router;
