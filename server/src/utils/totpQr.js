import crypto from 'node:crypto';
import { verifySignedStaticQr } from './qrCrypto.js';

export const TOTP_WINDOW_SECONDS = 30;

export function getTimeWindow(timestampMs = Date.now()) {
  return Math.floor(timestampMs / 1000 / TOTP_WINDOW_SECONDS);
}

/**
 * Menghasilkan token TOTP 16 karakter hex untuk window waktu 30 detik tertentu.
 */
export function computeTotpToken(rawSecret, timeWindow) {
  return crypto
    .createHmac('sha256', String(rawSecret))
    .update(String(timeWindow))
    .digest('hex')
    .slice(0, 16);
}

/**
 * Membentuk string payload QR Dinamis: ENTRIX-D1:<ticketCode>:<timeWindow>:<totpToken>
 */
export function buildDynamicQrPayload({ ticketCode, rawSecret, timestampMs = Date.now() }) {
  const timeWindow = getTimeWindow(timestampMs);
  const token = computeTotpToken(rawSecret, timeWindow);
  const secondsRemaining =
    TOTP_WINDOW_SECONDS - (Math.floor(timestampMs / 1000) % TOTP_WINDOW_SECONDS);

  return {
    qrString: `ENTRIX-D1:${ticketCode}:${timeWindow}:${token}`,
    timeWindow,
    secondsRemaining,
    windowSeconds: TOTP_WINDOW_SECONDS,
  };
}

/**
 * Memverifikasi QR Dinamis dengan toleransi ±1 window (±30 detik).
 */
export function verifyDynamicQrPayload({
  qrString,
  rawSecret,
  timestampMs = Date.now(),
  toleranceWindows = 1,
}) {
  const parts = String(qrString || '').trim().split(':');
  if (parts.length !== 4 || parts[0] !== 'ENTRIX-D1') {
    return { valid: false, reason: 'FORMAT_INVALID' };
  }

  const [, ticketCode, windowStr, token] = parts;
  const parsedWindow = Number(windowStr);
  if (!Number.isInteger(parsedWindow)) {
    return { valid: false, reason: 'WINDOW_INVALID' };
  }

  const currentWindow = getTimeWindow(timestampMs);
  if (Math.abs(parsedWindow - currentWindow) > toleranceWindows) {
    return { valid: false, ticketCode, reason: 'EXPIRED_WINDOW' };
  }

  const expectedToken = computeTotpToken(rawSecret, parsedWindow);
  const tokenBuf = Buffer.from(token, 'utf8');
  const expectedBuf = Buffer.from(expectedToken, 'utf8');
  if (tokenBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(tokenBuf, expectedBuf)) {
    return { valid: false, ticketCode, reason: 'TOKEN_MISMATCH' };
  }

  return { valid: true, ticketCode, timeWindow: parsedWindow };
}

/**
 * Mengidentifikasi jenis input QR (Dinamis, Statis Bertanda Tangan, atau Kode Tiket Manual).
 */
export function parseScannedQrInput(rawInput) {
  const clean = String(rawInput || '').trim();
  if (!clean) {
    return { mode: 'invalid', ticketCode: null };
  }

  if (clean.startsWith('ENTRIX-D1:')) {
    const parts = clean.split(':');
    return {
      mode: 'dynamic_totp',
      ticketCode: parts[1] || null,
      raw: clean,
    };
  }

  if (clean.startsWith('ENTRIX-S1:')) {
    const parsed = verifySignedStaticQr(clean);
    return {
      mode: 'static_signed',
      ticketCode: parsed.ticketCode || clean.split(':')[1] || null,
      staticValid: parsed.valid,
      raw: clean,
    };
  }

  return {
    mode: 'manual_code',
    ticketCode: clean.toUpperCase(),
    raw: clean,
  };
}
