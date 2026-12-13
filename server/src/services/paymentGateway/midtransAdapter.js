import crypto from 'node:crypto';
import { env } from '../../config/env.js';

export const midtransAdapter = {
  provider: 'midtrans',

  async createCharge({ order, paymentMethod }) {
    if (!env.payment.midtransServerKey) {
      throw new Error('MIDTRANS_SERVER_KEY belum dikonfigurasi di .env.');
    }
    // Kerangka integrasi Core API / Snap Midtrans siap dihubungkan ke endpoint Midtrans Sandbox/Prod
    const externalReference = `MID-${order.order_number}`;
    return {
      externalReference,
      instruction: {
        provider: 'midtrans',
        paymentMethod,
        amount: Number(order.total_amount),
        redirectUrl: `https://app.sandbox.midtrans.com/snap/v2/vtweb/${externalReference}`,
      },
    };
  },

  verifyWebhookSignature(req) {
    if (!env.payment.midtransServerKey) return false;
    const { order_id, status_code, gross_amount, signature_key } = req.body || {};
    if (!order_id || !status_code || !gross_amount || !signature_key) return false;

    const expected = crypto
      .createHash('sha512')
      .update(`${order_id}${status_code}${gross_amount}${env.payment.midtransServerKey}`)
      .digest('hex');

    const sigBuf = Buffer.from(String(signature_key), 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
  },
};
