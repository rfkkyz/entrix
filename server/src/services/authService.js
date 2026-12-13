import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  sequelize,
  User,
  Role,
  Membership,
  Tenant,
  TenantDomain,
  SubscriptionPlan,
  RefreshToken,
  OtpCode,
} from '../models/index.js';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
} from '../utils/jwt.js';
import { loadUserWithAccess } from '../middlewares/authenticate.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import { encryptPii } from '../utils/piiCrypto.js';
import { logger } from '../utils/logger.js';

const COMMON_WEAK_PASSWORDS = new Set([
  '12345678',
  '123456789',
  'password',
  'password123',
  'qwerty123',
  'admin123',
  'letmein1',
]);

function assertStrongPassword(password) {
  const pwd = String(password || '');
  if (pwd.length < 8 || !/[a-zA-Z]/.test(pwd) || !/\d/.test(pwd)) {
    throw createHttpError(
      400,
      'Kata sandi minimal 8 karakter dan wajib mengandung kombinasi huruf serta angka.'
    );
  }
  if (COMMON_WEAK_PASSWORDS.has(pwd.toLowerCase())) {
    throw createHttpError(400, 'Kata sandi terlalu umum. Gunakan kombinasi yang lebih unik.');
  }
}

async function recordLoginHistory({ userId = null, emailAttempted, req, success, failureReason = null }) {
  try {
    const ip =
      req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() || req?.ip || null;
    const ua = req?.headers?.['user-agent']?.slice(0, 250) || null;
    await sequelize.query(
      `INSERT INTO login_histories (user_id, email_attempted, ip_address, user_agent, success, failure_reason, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      {
        replacements: [userId, emailAttempted, ip, ua, success ? 1 : 0, failureReason],
      }
    );
  } catch (err) {
    logger.warn('Gagal mencatat login_histories', { error: err.message });
  }
}

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export async function issueSessionTokens(userId, req) {
  const accessToken = signAccessToken({ sub: userId });
  const rawRefreshToken = signRefreshToken({
    sub: userId,
    jti: crypto.randomUUID(),
  });

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await RefreshToken.create({
    user_id: userId,
    token_hash: hashToken(rawRefreshToken),
    user_agent: req?.headers?.['user-agent']?.slice(0, 250) || null,
    ip_address: req?.ip || null,
    expires_at: expiresAt,
  });

  const userAccess = await loadUserWithAccess(userId);
  return { accessToken, refreshToken: rawRefreshToken, user: userAccess };
}

export async function registerBuyer({ name, email, phone, password, req }) {
  assertStrongPassword(password);
  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.findOne({ where: { email: normalizedEmail } });
  if (existing) {
    throw createHttpError(409, 'Email sudah terdaftar.');
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const createdUser = await sequelize.transaction(async (t) => {
    const user = await User.create(
      {
        name: name.trim(),
        email: normalizedEmail,
        phone: phone?.trim() || null,
        encrypted_phone: phone?.trim() ? encryptPii(phone.trim()) : null,
        password_hash: passwordHash,
        status: 'active',
        privacy_accepted_at: new Date(),
      },
      { transaction: t }
    );

    const buyerRole = await Role.findOne({ where: { code: 'buyer' }, transaction: t });
    if (!buyerRole) {
      throw createHttpError(500, 'Role buyer belum tersedia di database. Jalankan seeder.');
    }

    await Membership.create(
      {
        user_id: user.id,
        role_id: buyerRole.id,
        tenant_id: null,
        status: 'active',
      },
      { transaction: t, allowCrossTenant: true }
    );

    return user;
  });

  await recordAuditLog({
    actorUserId: createdUser.id,
    action: 'auth.register_buyer',
    targetType: 'User',
    targetId: createdUser.id,
    req,
  });

  return issueSessionTokens(createdUser.id, req);
}

export async function registerOrganizer({
  name,
  email,
  phone,
  password,
  organizationName,
  organizationSlug,
  city,
  req,
}) {
  assertStrongPassword(password);
  const normalizedEmail = email.toLowerCase().trim();
  const normalizedSlug = organizationSlug
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-');

  const existingUser = await User.findOne({ where: { email: normalizedEmail } });
  if (existingUser) {
    throw createHttpError(409, 'Email sudah terdaftar.');
  }

  const existingTenant = await Tenant.findOne({ where: { slug: normalizedSlug } });
  if (existingTenant) {
    throw createHttpError(409, 'Slug organisasi sudah digunakan, silakan pilih slug lain.');
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const result = await sequelize.transaction(async (t) => {
    const starterPlan = await SubscriptionPlan.findOne({
      where: { code: 'starter' },
      transaction: t,
    });
    if (!starterPlan) {
      throw createHttpError(500, 'Paket starter belum tersedia. Jalankan seeder.');
    }

    const user = await User.create(
      {
        name: name.trim(),
        email: normalizedEmail,
        phone: phone?.trim() || null,
        password_hash: passwordHash,
        status: 'active',
      },
      { transaction: t }
    );

    const tenant = await Tenant.create(
      {
        subscription_plan_id: starterPlan.id,
        name: organizationName.trim(),
        slug: normalizedSlug,
        city: city?.trim() || null,
        status: 'pending_kyc',
        kyc_status: 'unsubmitted',
      },
      { transaction: t }
    );

    await TenantDomain.create(
      {
        tenant_id: tenant.id,
        domain: `${normalizedSlug}.localhost`,
        type: 'subdomain',
        is_verified: true,
        is_primary: true,
      },
      { transaction: t, allowCrossTenant: true }
    );

    const ownerRole = await Role.findOne({
      where: { code: 'tenant_owner' },
      transaction: t,
    });

    await Membership.create(
      {
        user_id: user.id,
        role_id: ownerRole.id,
        tenant_id: tenant.id,
        status: 'active',
      },
      { transaction: t, allowCrossTenant: true }
    );

    return { user, tenant };
  });

  await recordAuditLog({
    actorUserId: result.user.id,
    tenantId: result.tenant.id,
    action: 'auth.register_organizer',
    targetType: 'Tenant',
    targetId: result.tenant.id,
    metadata: { slug: result.tenant.slug },
    req,
  });

  return issueSessionTokens(result.user.id, req);
}

export async function loginWithPassword({ email, password, req }) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.scope('withPassword').findOne({
    where: { email: normalizedEmail },
  });

  if (!user || !user.password_hash) {
    await recordLoginHistory({
      emailAttempted: normalizedEmail,
      req,
      success: false,
      failureReason: 'invalid_credentials',
    });
    await recordAuditLog({
      action: 'auth.login_failed',
      targetType: 'User',
      metadata: { email: normalizedEmail },
      severity: 'warning',
      req,
    });
    throw createHttpError(401, 'Email atau kata sandi salah.');
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    await recordLoginHistory({
      userId: user.id,
      emailAttempted: normalizedEmail,
      req,
      success: false,
      failureReason: 'account_locked',
    });
    throw createHttpError(
      423,
      'Akun terkunci sementara karena terlalu banyak percobaan login gagal. Coba lagi dalam 15 menit.'
    );
  }

  if (user.status !== 'active') {
    await recordLoginHistory({
      userId: user.id,
      emailAttempted: normalizedEmail,
      req,
      success: false,
      failureReason: 'account_suspended',
    });
    throw createHttpError(403, 'Akun Anda sedang ditangguhkan.');
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    const nextFailed = (user.failed_login_attempts || 0) + 1;
    const lockUntil = nextFailed >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
    await user.update({
      failed_login_attempts: nextFailed,
      locked_until: lockUntil,
    });
    await recordLoginHistory({
      userId: user.id,
      emailAttempted: normalizedEmail,
      req,
      success: false,
      failureReason: lockUntil ? 'locked_after_5_attempts' : 'wrong_password',
    });
    await recordAuditLog({
      actorUserId: user.id,
      action: lockUntil ? 'auth.account_locked' : 'auth.login_failed',
      targetType: 'User',
      targetId: user.id,
      severity: lockUntil ? 'critical' : 'warning',
      req,
    });
    if (lockUntil) {
      throw createHttpError(
        423,
        'Akun dikunci selama 15 menit karena 5 kali gagal login berturut-turut.'
      );
    }
    throw createHttpError(401, 'Email atau kata sandi salah.');
  }

  await user.update({
    last_login_at: new Date(),
    failed_login_attempts: 0,
    locked_until: null,
  });

  await recordLoginHistory({
    userId: user.id,
    emailAttempted: normalizedEmail,
    req,
    success: true,
  });

  await recordAuditLog({
    actorUserId: user.id,
    action: 'auth.login_password',
    targetType: 'User',
    targetId: user.id,
    req,
  });

  return issueSessionTokens(user.id, req);
}

export async function refreshSession({ rawRefreshToken, req }) {
  if (!rawRefreshToken) {
    throw createHttpError(401, 'Refresh token tidak ditemukan.');
  }

  let payload;
  try {
    payload = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw createHttpError(401, 'Refresh token tidak valid atau sudah kedaluwarsa.');
  }

  const tokenRecord = await RefreshToken.findOne({
    where: {
      token_hash: hashToken(rawRefreshToken),
      user_id: payload.sub,
    },
  });

  if (!tokenRecord || tokenRecord.revoked_at || new Date(tokenRecord.expires_at) <= new Date()) {
    throw createHttpError(401, 'Sesi refresh token sudah dicabut atau kedaluwarsa.');
  }

  // Rotasi refresh token agar token lama tidak dapat dipakai ulang
  await tokenRecord.update({ revoked_at: new Date() });
  return issueSessionTokens(payload.sub, req);
}

export async function logout({ rawRefreshToken, userId, req }) {
  if (rawRefreshToken) {
    await RefreshToken.update(
      { revoked_at: new Date() },
      { where: { token_hash: hashToken(rawRefreshToken) } }
    );
  }

  if (userId) {
    await recordAuditLog({
      actorUserId: userId,
      action: 'auth.logout',
      targetType: 'User',
      targetId: userId,
      req,
    });
  }
}

export async function requestOtp({ identifier, channel = 'email' }) {
  const cleanIdentifier = identifier.toLowerCase().trim();
  const code = String(crypto.randomInt(100000, 999999));

  // Hanguskan OTP lama yang belum terpakai agar hanya kode terbaru yang berlaku
  await OtpCode.update(
    { consumed_at: new Date() },
    { where: { identifier: cleanIdentifier, purpose: 'login', consumed_at: null } }
  );

  await OtpCode.create({
    identifier: cleanIdentifier,
    channel,
    code_hash: hashToken(code),
    purpose: 'login',
    expires_at: new Date(Date.now() + 5 * 60 * 1000),
  });

  // Fallback development lokal: cetak OTP ke terminal server (adapter SMTP/WA dihubungkan di Fase 3)
  logger.info(`[OTP ${channel.toUpperCase()}] Kode untuk ${cleanIdentifier}: ${code}`);

  return {
    sent: true,
    channel,
    expiresInSeconds: 300,
    ...(process.env.NODE_ENV === 'development' ? { devOtpPreview: code } : {}),
  };
}

export async function verifyOtp({ identifier, code, req }) {
  const cleanIdentifier = identifier.toLowerCase().trim();

  const otpRecord = await OtpCode.findOne({
    where: {
      identifier: cleanIdentifier,
      purpose: 'login',
      consumed_at: null,
    },
    order: [
      ['created_at', 'DESC'],
      ['id', 'DESC'],
    ],
  });

  if (
    !otpRecord ||
    new Date(otpRecord.expires_at) <= new Date() ||
    otpRecord.code_hash !== hashToken(String(code).trim())
  ) {
    throw createHttpError(401, 'Kode OTP salah atau sudah kedaluwarsa.');
  }

  await otpRecord.update({ consumed_at: new Date() });

  const user = await User.findOne({
    where: otpRecord.channel === 'email' ? { email: cleanIdentifier } : { phone: cleanIdentifier },
  });

  if (!user) {
    throw createHttpError(404, 'Akun dengan kontak tersebut belum terdaftar.');
  }

  await user.update({
    last_login_at: new Date(),
    ...(otpRecord.channel === 'email' && !user.email_verified_at
      ? { email_verified_at: new Date() }
      : {}),
    ...(otpRecord.channel === 'whatsapp' && !user.phone_verified_at
      ? { phone_verified_at: new Date() }
      : {}),
  });

  await recordAuditLog({
    actorUserId: user.id,
    action: 'auth.login_otp',
    targetType: 'User',
    targetId: user.id,
    metadata: { channel: otpRecord.channel },
    req,
  });

  return issueSessionTokens(user.id, req);
}

export async function forgotPassword({ email, req }) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ where: { email: normalizedEmail } });
  if (!user) {
    return { sent: true };
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  await OtpCode.update(
    { consumed_at: new Date() },
    { where: { identifier: normalizedEmail, purpose: 'password_reset', consumed_at: null } }
  );
  await OtpCode.create({
    identifier: normalizedEmail,
    channel: 'email',
    code_hash: hashToken(rawToken),
    purpose: 'password_reset',
    expires_at: new Date(Date.now() + 15 * 60 * 1000),
  });

  await sequelize.query(
    `INSERT INTO email_outbox (to_email, subject, body_html, status, attempts, created_at, updated_at)
     VALUES (?, ?, ?, 'pending', 0, NOW(), NOW())`,
    {
      replacements: [
        normalizedEmail,
        'Reset Kata Sandi ENTRIX',
        `<p>Gunakan token berikut untuk reset kata sandi (berlaku 15 menit): <b>${rawToken}</b></p>`,
      ],
    }
  );

  await recordAuditLog({
    actorUserId: user.id,
    action: 'auth.forgot_password',
    targetType: 'User',
    targetId: user.id,
    req,
  });

  return {
    sent: true,
    ...(process.env.NODE_ENV !== 'production' ? { devResetToken: rawToken } : {}),
  };
}

export async function resetPassword({ email, token, newPassword, req }) {
  assertStrongPassword(newPassword);
  const normalizedEmail = email.toLowerCase().trim();
  const record = await OtpCode.findOne({
    where: {
      identifier: normalizedEmail,
      purpose: 'password_reset',
      consumed_at: null,
    },
    order: [['id', 'DESC']],
  });

  if (
    !record ||
    new Date(record.expires_at) <= new Date() ||
    record.code_hash !== hashToken(String(token).trim())
  ) {
    throw createHttpError(400, 'Token pemulihan kata sandi tidak valid atau sudah kedaluwarsa.');
  }

  const user = await User.scope('withPassword').findOne({ where: { email: normalizedEmail } });
  if (!user) {
    throw createHttpError(404, 'Akun tidak ditemukan.');
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await record.update({ consumed_at: new Date() });
  await user.update({
    password_hash: passwordHash,
    failed_login_attempts: 0,
    locked_until: null,
  });
  await RefreshToken.update(
    { revoked_at: new Date() },
    { where: { user_id: user.id, revoked_at: null } }
  );

  await recordAuditLog({
    actorUserId: user.id,
    action: 'auth.reset_password',
    targetType: 'User',
    targetId: user.id,
    req,
  });
}

export async function changePassword({ userId, oldPassword, newPassword, req }) {
  assertStrongPassword(newPassword);
  const user = await User.scope('withPassword').findByPk(userId);
  if (!user || !user.password_hash) {
    throw createHttpError(400, 'Akun tidak memiliki kata sandi lokal.');
  }

  const valid = await bcrypt.compare(oldPassword, user.password_hash);
  if (!valid) {
    throw createHttpError(401, 'Kata sandi lama salah.');
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await user.update({ password_hash: passwordHash });

  await recordAuditLog({
    actorUserId: user.id,
    action: 'auth.change_password',
    targetType: 'User',
    targetId: user.id,
    req,
  });
}

export async function listActiveSessions(userId) {
  return RefreshToken.findAll({
    where: { user_id: userId, revoked_at: null },
    attributes: ['id', 'ip_address', 'user_agent', 'expires_at', 'created_at'],
    order: [['created_at', 'DESC']],
  });
}

export async function revokeAllSessions(userId, req) {
  await RefreshToken.update(
    { revoked_at: new Date() },
    { where: { user_id: userId, revoked_at: null } }
  );
  await recordAuditLog({
    actorUserId: userId,
    action: 'auth.revoke_all_sessions',
    targetType: 'User',
    targetId: userId,
    req,
  });
}

export async function getLoginHistory(userId) {
  const [rows] = await sequelize.query(
    `SELECT id, email_attempted, ip_address, user_agent, success, failure_reason, created_at
     FROM login_histories WHERE user_id = ? ORDER BY id DESC LIMIT 30`,
    { replacements: [userId] }
  );
  return rows;
}

export async function generateApiKey(userId, req) {
  const rawKey = `entrix_${crypto.randomBytes(24).toString('hex')}`;
  const keyHash = hashToken(rawKey);
  await User.update({ api_key_hash: keyHash }, { where: { id: userId } });
  await recordAuditLog({
    actorUserId: userId,
    action: 'auth.generate_api_key',
    targetType: 'User',
    targetId: userId,
    req,
  });
  return { apiKey: rawKey };
}

export async function revokeApiKey(userId, req) {
  await User.update({ api_key_hash: null }, { where: { id: userId } });
  await recordAuditLog({
    actorUserId: userId,
    action: 'auth.revoke_api_key',
    targetType: 'User',
    targetId: userId,
    req,
  });
}

export async function updatePreferences(userId, { preferredLocale, notificationPrefs }) {
  const updates = {};
  if (preferredLocale && ['id', 'en'].includes(preferredLocale)) {
    updates.preferred_locale = preferredLocale;
  }
  if (notificationPrefs !== undefined) {
    updates.notification_prefs_json = JSON.stringify(notificationPrefs);
  }
  await User.update(updates, { where: { id: userId } });
  return User.findByPk(userId);
}

export async function acceptPrivacyPolicy(userId) {
  await User.update({ privacy_accepted_at: new Date() }, { where: { id: userId } });
  return { privacyAcceptedAt: new Date().toISOString() };
}

export async function exportMyPersonalData(userId) {
  const user = await User.findByPk(userId);
  const [orders] = await sequelize.query(
    `SELECT id, order_number, status, total_amount, created_at FROM orders WHERE user_id = ? ORDER BY id DESC`,
    { replacements: [userId] }
  );
  const loginHistory = await getLoginHistory(userId);
  return { user, orders, loginHistory, exportedAt: new Date().toISOString() };
}

export async function anonymizeMyAccount(userId, req) {
  await sequelize.query('CALL sp_anonymize_user_pii(?, @out_status)', {
    replacements: [userId],
  });
  await revokeAllSessions(userId, req);
  await recordAuditLog({
    actorUserId: userId,
    action: 'auth.anonymize_account',
    targetType: 'User',
    targetId: userId,
    severity: 'warning',
    req,
  });
  return { anonymized: true };
}
