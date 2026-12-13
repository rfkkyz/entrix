import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { env } from '../../config/env.js';

export function signSandboxWebhook(payloadObj) {
  const body = typeof payloadObj === 'string' ? payloadObj : JSON.stringify(payloadObj);
  return crypto
    .createHmac('sha256', env.payment.webhookSecret)
    .update(body)
    .digest('hex');
}

export const sandboxAdapter = {
  provider: 'sandbox',

  async createCharge({ order, paymentMethod }) {
    const externalReference = `SBX-${order.order_number}-${Date.now()}`;
    const instruction = {
      provider: 'sandbox',
      paymentMethod,
      amount: Number(order.total_amount),
      expiresAt: order.expires_at,
    };

    if (paymentMethod === 'qris') {
      const qrisString = `00020101021226580016ID.ENTRIX.QRIS0118${order.order_number}520459995303360540${Math.round(
        Number(order.total_amount)
      )}5802ID5906ENTRIX6007JAKARTA6304ABCD`;
      instruction.qrisString = qrisString;
      instruction.qrisImageDataUrl = await QRCode.toDataURL(qrisString, { width: 240, margin: 1 });
    } else if (paymentMethod.startsWith('va_')) {
      const bank = paymentMethod.replace('va_', '').toUpperCase();
      instruction.bank = bank;
      instruction.vaNumber = `88010${String(order.id).padStart(4, '0')}${String(Date.now()).slice(-6)}`;
    } else if (['gopay', 'ovo', 'dana', 'shopeepay'].includes(paymentMethod)) {
      instruction.wallet = paymentMethod.toUpperCase();
      instruction.deeplinkUrl = `${env.clientUrl}/checkout/order/${order.order_number}`;
    } else {
      instruction.cardInfo = 'Sandbox 3DS Card Simulation';
    }

    return {
      externalReference,
      instruction,
    };
  },

  verifyWebhookSignature(req) {
    const signature = req.headers['x-webhook-signature'];
    if (!signature) return false;
    const expected = signSandboxWebhook(req.body);
    const sigBuf = Buffer.from(String(signature), 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  },
};
