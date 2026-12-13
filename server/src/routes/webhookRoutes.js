import { Router } from 'express';
import * as checkoutController from '../controllers/checkoutController.js';

const router = Router();

router.post('/payment/:provider', checkoutController.handlePaymentWebhook);

export default router;
