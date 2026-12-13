import crypto from 'node:crypto';
import { env } from '../../config/env.js';

export const xenditAdapter = {
  provider: 'xendit',

  async createCharge({ order, paymentMethod }) {
    if (!env.payment.xenditSecretKey) {
      throw new Error('XENDIT_SECRET_KEY belum dikonfigurasi di .env.');
    }
    const externalReference = `XND-${order.order_number}`;
    return {
      externalReference,
      instruction: {
        provider: 'xendit',
        paymentMethod,
        amount: Number(order.total_amount),
        invoiceUrl: `https://checkout-staging.xendit.co/web/${externalReference}`,
      },
    };
  },

  verifyWebhookSignature(req) {
    const callbackToken = req.headers['x-callback-token'];
    const expected = env.payment.webhookSecret;
    if (!callbackToken || !expected) return false;
    const tokBuf = Buffer.from(String(callbackToken), 'utf8');
    const expBuf = Buffer.from(String(expected), 'utf8');
    return tokBuf.length === expBuf.length && crypto.timingSafeEqual(tokBuf, expBuf);
  },
};
