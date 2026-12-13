import crypto from 'node:crypto';
import { env } from '../config/env.js';

function getAesKey() {
  return crypto.createHash('sha256').update(env.qr.encryptionKey).digest();
}

export function generateQrSecret() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Mengenkripsi secret QR tiket dengan AES-256-GCM sebelum disimpan ke database.
 */
export function encryptQrSecret(plainSecret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainSecret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Mendekripsi secret QR tiket (hanya dipanggil untuk pemilik sah tiket).
 */
export function decryptQrSecret(payload) {
  const [ivHex, tagHex, dataHex] = String(payload || '').split(':');
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error('Format qr_secret_encrypted tidak valid.');
  }
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getAesKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Membuat tanda tangan HMAC untuk QR statis fallback (digunakan pada unduhan PDF / cetak).
 */
export function buildSignedStaticQr({ ticketCode, eventId }) {
  const message = `${ticketCode}:${eventId}`;
  const sig = crypto
    .createHmac('sha256', env.qr.signingSecret)
    .update(message)
    .digest('hex')
    .slice(0, 32);
  return {
    signature: sig,
    qrString: `ENTRIX-S1:${ticketCode}:${eventId}:${sig}`,
  };
}

export function verifySignedStaticQr(qrString) {
  const parts = String(qrString || '').split(':');
  if (parts.length !== 4 || parts[0] !== 'ENTRIX-S1') {
    return { valid: false };
  }
  const [, ticketCode, eventIdStr, sig] = parts;
  const expected = buildSignedStaticQr({ ticketCode, eventId: Number(eventIdStr) }).signature;
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return { valid: false };
  const valid = crypto.timingSafeEqual(sigBuf, expBuf);
  return { valid, ticketCode, eventId: Number(eventIdStr) };
}
