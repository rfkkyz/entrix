import {
  Tenant,
  SubscriptionPlan,
  User,
  Role,
  Permission,
  RolePermission,
  Membership,
  AuditLog,
  TenantKyc,
  Event,
} from '../models/index.js';
import { sequelize } from '../config/db.js';
import { recordAuditLog } from '../utils/auditLogger.js';

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export async function getPlatformDashboardSummary() {
  const [
    totalTenants,
    activeTenants,
    pendingKycTenants,
    pendingKycQueue,
    pendingEventsQueue,
    totalUsers,
    recentAuditLogs,
  ] = await Promise.all([
    Tenant.count(),
    Tenant.count({ where: { status: 'active' } }),
    Tenant.count({ where: { status: 'pending_kyc' } }),
    TenantKyc.count({ where: { status: 'pending' }, allowCrossTenant: true }),
    Event.count({ where: { status: 'pending_review' }, allowCrossTenant: true }),
    User.count(),
    AuditLog.findAll({
      limit: 8,
      order: [['created_at', 'DESC']],
      include: [
        { model: User, as: 'actor', attributes: ['id', 'name', 'email'] },
        { model: Tenant, as: 'tenant', attributes: ['id', 'name', 'slug'] },
      ],
    }),
  ]);

  return {
    stats: {
      totalTenants,
      activeTenants,
      pendingKycTenants,
      pendingKycQueue,
      pendingEventsQueue,
      totalUsers,
      totalGmv: 0, // Diisi di Fase 3 & 5
    },
    recentAuditLogs,
  };
}

export async function listAllTenants() {
  return Tenant.findAll({
    include: [{ model: SubscriptionPlan, as: 'plan' }],
    order: [['created_at', 'DESC']],
  });
}

export async function updateTenantStatus(tenantId, { status, kyc_status }, actorUserId, req) {
  const tenant = await Tenant.findByPk(tenantId);
  if (!tenant) {
    throw createHttpError(404, 'Tenant tidak ditemukan.');
  }

  const updates = {};
  if (status) updates.status = status;
  if (kyc_status) updates.kyc_status = kyc_status;

  await tenant.update(updates);

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'admin.tenant_status_updated',
    targetType: 'Tenant',
    targetId: tenant.id,
    metadata: updates,
    req,
  });

  return tenant;
}

export async function listRolesAndPermissions() {
  const [roles, permissions, platformMembers] = await Promise.all([
    Role.findAll({
      include: [{ model: Permission, as: 'permissions', through: { attributes: [] } }],
      order: [['scope', 'ASC'], ['id', 'ASC']],
    }),
    Permission.findAll({ order: [['module', 'ASC'], ['code', 'ASC']] }),
    Membership.findAll({
      where: { tenant_id: null },
      allowCrossTenant: true,
      include: [
        { model: User, as: 'user', attributes: ['id', 'name', 'email', 'status'] },
        { model: Role, as: 'role', attributes: ['id', 'code', 'name', 'scope'] },
      ],
    }),
  ]);

  return { roles, permissions, platformMembers };
}

export async function createPlatformRole(
  { code, name, description, permissionCodes = [] },
  actorUserId,
  req
) {
  const cleanCode = code.toLowerCase().trim().replace(/[^a-z0-9_]/g, '_');
  const existing = await Role.findOne({ where: { code: cleanCode } });
  if (existing) {
    throw createHttpError(409, 'Kode role sudah digunakan.');
  }

  const role = await sequelize.transaction(async (t) => {
    const createdRole = await Role.create(
      {
        code: cleanCode,
        name: name.trim(),
        scope: 'platform',
        description: description || null,
        is_system: false,
      },
      { transaction: t }
    );

    if (permissionCodes.length > 0) {
      const perms = await Permission.findAll({
        where: { code: permissionCodes },
        transaction: t,
      });

      await RolePermission.bulkCreate(
        perms.map((p) => ({ role_id: createdRole.id, permission_id: p.id })),
        { transaction: t }
      );
    }

    return createdRole;
  });

  await recordAuditLog({
    actorUserId,
    action: 'admin.role_created',
    targetType: 'Role',
    targetId: role.id,
    metadata: { code: cleanCode, permissionCodes },
    req,
  });

  return Role.findByPk(role.id, {
    include: [{ model: Permission, as: 'permissions', through: { attributes: [] } }],
  });
}

export async function listAuditLogs({ limit = 50, tenantId = null }) {
  const where = {};
  if (tenantId) where.tenant_id = Number(tenantId);

  return AuditLog.findAll({
    where,
    limit: Math.min(Number(limit) || 50, 200),
    order: [['created_at', 'DESC']],
    include: [
      { model: User, as: 'actor', attributes: ['id', 'name', 'email'] },
      { model: Tenant, as: 'tenant', attributes: ['id', 'name', 'slug'] },
    ],
  });
}
