export const TOTP_WINDOW_SECONDS = 30;

export function getTimeWindow(timestampMs = Date.now()) {
  return Math.floor(timestampMs / 1000 / TOTP_WINDOW_SECONDS);
}

/**
 * Menghitung HMAC-SHA256 (16 char hex) di browser menggunakan Web Crypto API
 * agar identik dengan totpQr.js di server (mendukung rotasi 30 detik & validasi offline).
 */
export async function computeTotpTokenBrowser(rawSecret, timeWindow) {
  const encoder = new TextEncoder();
  const key = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(String(rawSecret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await window.crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(String(timeWindow))
  );
  const bytes = Array.from(new Uint8Array(signature));
  const hex = bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  return hex.slice(0, 16);
}

export async function buildDynamicQrBrowser({ ticketCode, rawSecret, timestampMs = Date.now() }) {
  const timeWindow = getTimeWindow(timestampMs);
  const token = await computeTotpTokenBrowser(rawSecret, timeWindow);
  const secondsRemaining =
    TOTP_WINDOW_SECONDS - (Math.floor(timestampMs / 1000) % TOTP_WINDOW_SECONDS);

  return {
    qrString: `ENTRIX-D1:${ticketCode}:${timeWindow}:${token}`,
    timeWindow,
    secondsRemaining,
  };
}

export async function verifyDynamicQrBrowser({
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

  const expected = await computeTotpTokenBrowser(rawSecret, parsedWindow);
  if (expected !== token) {
    return { valid: false, ticketCode, reason: 'TOKEN_MISMATCH' };
  }

  return { valid: true, ticketCode, timeWindow: parsedWindow };
}
