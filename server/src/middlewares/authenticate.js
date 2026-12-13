import { User, Membership, Role, Permission, Tenant } from '../models/index.js';
import { ACCESS_COOKIE_NAME, verifyAccessToken } from '../utils/jwt.js';

/**
 * Mengambil data lengkap user beserta daftar membership dan permission aktifnya.
 */
export async function loadUserWithAccess(userId) {
  const user = await User.findByPk(userId);
  if (!user || user.status !== 'active') {
    return null;
  }

  // Query lintas-tenant secara eksplisit karena satu user bisa punya beberapa role/tenant
  const memberships = await Membership.findAll({
    where: { user_id: user.id, status: 'active' },
    allowCrossTenant: true,
    include: [
      {
        model: Role,
        as: 'role',
        include: [{ model: Permission, as: 'permissions', through: { attributes: [] } }],
      },
      {
        model: Tenant,
        as: 'tenant',
        attributes: ['id', 'name', 'slug', 'status', 'kyc_status', 'primary_color'],
        required: false,
      },
    ],
  });

  const now = new Date();
  const activeMemberships = memberships
    .filter((m) => !m.expires_at || new Date(m.expires_at) > now)
    .map((m) => ({
      id: m.id,
      tenantId: m.tenant_id,
      tenant: m.tenant ? m.tenant.toJSON() : null,
      roleCode: m.role?.code,
      roleName: m.role?.name,
      scope: m.role?.scope,
      expiresAt: m.expires_at,
      permissions: (m.role?.permissions || []).map((p) => p.code),
    }));

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    status: user.status,
    emailVerifiedAt: user.email_verified_at,
    memberships: activeMemberships,
    hasPlatformPermission(permCode) {
      return activeMemberships.some(
        (m) =>
          m.scope === 'platform' &&
          (m.roleCode === 'super_admin' || m.permissions.includes(permCode))
      );
    },
    hasTenantPermission(permCode, tenantId) {
      if (!tenantId) return false;
      return activeMemberships.some(
        (m) =>
          Number(m.tenantId) === Number(tenantId) &&
          m.permissions.includes(permCode)
      );
    },
    hasBuyerPermission(permCode) {
      return activeMemberships.some(
        (m) => m.scope === 'buyer' && m.permissions.includes(permCode)
      );
    },
  };
}

function extractAccessToken(req) {
  if (req.cookies?.[ACCESS_COOKIE_NAME]) {
    return req.cookies[ACCESS_COOKIE_NAME];
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }
  return null;
}

/**
 * Middleware wajib login: membaca JWT dari cookie httpOnly.
 */
export async function authenticate(req, res, next) {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Silakan login terlebih dahulu.',
      });
    }

    const payload = verifyAccessToken(token);
    const userAccess = await loadUserWithAccess(payload.sub);
    if (!userAccess) {
      return res.status(401).json({
        success: false,
        message: 'Sesi pengguna tidak valid atau akun dinonaktifkan.',
      });
    }

    req.user = userAccess;
    return next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Token akses kedaluwarsa atau tidak valid.',
    });
  }
}

/**
 * Middleware opsional: mengisi req.user jika sudah login, tetap lanjut jika tamu.
 */
export async function optionalAuthenticate(req, res, next) {
  try {
    const token = extractAccessToken(req);
    if (token) {
      const payload = verifyAccessToken(token);
      req.user = await loadUserWithAccess(payload.sub);
    }
  } catch {
    req.user = null;
  }
  return next();
}
