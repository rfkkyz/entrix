import crypto from 'node:crypto';

function getPiiKey() {
  const raw =
    process.env.PII_ENCRYPTION_KEY ||
    process.env.QR_ENCRYPTION_KEY ||
    'entrix_pii_default_dev_key_32_chars_2026';
  return crypto.createHash('sha256').update(raw).digest();
}

/**
 * Mengenkripsi data PII (mis. nomor HP) dengan AES-256-GCM.
 */
export function encryptPii(plainText) {
  if (!plainText) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getPiiKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plainText), 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Mendekripsi data PII terenkripsi AES-256-GCM.
 */
export function decryptPii(payload) {
  if (!payload) return null;
  const parts = String(payload).split(':');
  if (parts.length !== 3) return null;
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getPiiKey(),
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
 * Menyamarkan PII (nomor HP, email, NIK) sebelum dikirim ke AI atau log eksternal.
 */
export function maskPiiText(input) {
  if (!input) return '';
  let text = String(input);
  // Mask email: budi.santoso@gmail.com -> bu***@gmail.com
  text = text.replace(
    /([a-zA-Z0-9._%+-]{1,2})[a-zA-Z0-9._%+-]*(@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g,
    '$1***$2'
  );
  // Mask 16-digit NIK
  text = text.replace(/\b(\d{4})\d{8}(\d{4})\b/g, '$1********$2');
  // Mask nomor HP Indonesia (08xx / +628xx / 628xx)
  text = text.replace(/(\+?62|0)8\d{6,11}/g, (match) => {
    if (match.length <= 7) return '****';
    return `${match.slice(0, 4)}****${match.slice(-3)}`;
  });
  return text;
}
