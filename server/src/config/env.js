import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Memuat file .env dari root repository (ENTRIX (TIKET)/.env)
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

// Konfigurasi terpusat agar mudah diganti (misalnya nama merek platform)
export const env = {
  appName: process.env.APP_NAME || 'ENTRIX',
  appSlogan: process.env.APP_SLOGAN || 'Platform Tiket Event Multi-Tenant Indonesia',
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5001),

  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  appBaseDomain: process.env.APP_BASE_DOMAIN || 'localhost',

  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    name: process.env.DB_NAME || 'entrix_dev',
    testName: process.env.DB_TEST_NAME || 'entrix_test',
    user: process.env.DB_USER || 'root',
    pass: process.env.DB_PASS ?? '',
    dialect: process.env.DB_DIALECT || 'mysql',
  },

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'dev_access_secret_entrix_min_32_chars',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret_entrix_min_32_chars',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },

  cookie: {
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: process.env.COOKIE_SAME_SITE || 'lax',
  },

  redisUrl: process.env.REDIS_URL || '',

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    callbackUrl:
      process.env.GOOGLE_CALLBACK_URL || 'http://localhost:5000/api/v1/auth/google/callback',
  },

  defaultTimezone: process.env.DEFAULT_TIMEZONE || 'Asia/Jakarta',
  defaultCurrency: process.env.DEFAULT_CURRENCY || 'IDR',
  appPublicUrl: process.env.APP_PUBLIC_URL || `http://localhost:${process.env.PORT || 5001}`,

  kycRules: {
    freeEventMaxQuotaUnverified: Number(process.env.FREE_EVENT_MAX_QUOTA_UNVERIFIED || 200),
    freeEventMaxActiveUnverified: Number(process.env.FREE_EVENT_MAX_ACTIVE_UNVERIFIED || 2),
  },

  s3: {
    endpoint: process.env.S3_ENDPOINT || '',
    region: process.env.S3_REGION || 'ap-southeast-1',
    bucket: process.env.S3_BUCKET || '',
    accessKey: process.env.S3_ACCESS_KEY || '',
    secretKey: process.env.S3_SECRET_KEY || '',
    publicUrl: process.env.S3_PUBLIC_URL || '',
  },

  checkout: {
    lockMinutes: Number(process.env.CHECKOUT_LOCK_MINUTES || 10),
  },

  qr: {
    encryptionKey:
      process.env.QR_ENCRYPTION_KEY || 'entrix_qr_secret_aes256_dev_key_32chars_2026',
    signingSecret:
      process.env.QR_SIGNING_SECRET || 'entrix_qr_static_hmac_secret_dev_2026',
  },

  payment: {
    provider: process.env.PAYMENT_PROVIDER || 'sandbox',
    webhookSecret:
      process.env.PAYMENT_WEBHOOK_SECRET || 'entrix_webhook_hmac_secret_dev_2026',
    midtransServerKey: process.env.MIDTRANS_SERVER_KEY || '',
    midtransClientKey: process.env.MIDTRANS_CLIENT_KEY || '',
    xenditSecretKey: process.env.XENDIT_SECRET_KEY || '',
  },

  notification: {
    smtpHost: process.env.SMTP_HOST || '',
    smtpPort: Number(process.env.SMTP_PORT || 587),
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
    smtpFrom: process.env.SMTP_FROM || 'ENTRIX <noreply@entrix.id>',
    whatsappProvider: process.env.WHATSAPP_PROVIDER || 'console',
    whatsappApiKey: process.env.WHATSAPP_API_KEY || '',
  },
};
