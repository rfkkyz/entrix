import bcrypt from 'bcryptjs';
import { Op } from 'sequelize';
import {
  Tenant,
  TenantDomain,
  SubscriptionPlan,
  Membership,
  User,
  Role,
  Event,
  EventSession,
  TicketType,
  Venue,
} from '../models/index.js';
import { formatEventForPublic } from './eventService.js';
import { recordAuditLog } from '../utils/auditLogger.js';

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export async function listPublicTenants() {
  return Tenant.findAll({
    where: { status: 'active' },
    attributes: ['id', 'name', 'slug', 'description', 'logo_url', 'primary_color', 'city'],
    include: [
      {
        model: SubscriptionPlan,
        as: 'plan',
        attributes: ['code', 'name'],
      },
    ],
    order: [['name', 'ASC']],
  });
}

export async function getPublicTenantBySlug(slug) {
  const tenant = await Tenant.findOne({
    where: {
      slug: String(slug).toLowerCase().trim(),
      status: { [Op.ne]: 'suspended' },
    },
    attributes: [
      'id',
      'name',
      'slug',
      'description',
      'logo_url',
      'banner_url',
      'primary_color',
      'city',
      'instagram_url',
      'tiktok_url',
      'website_url',
      'whatsapp_contact',
      'status',
      'kyc_status',
    ],
    include: [
      {
        model: SubscriptionPlan,
        as: 'plan',
        attributes: ['code', 'name', 'platform_fee_percent', 'platform_fee_fixed'],
      },
    ],
  });

  if (!tenant) {
    throw createHttpError(404, 'Etalase penyelenggara tidak ditemukan.');
  }

  // Query domain tenant dengan filter eksplisit untuk etalase publik
  const [domains, rawEvents] = await Promise.all([
    TenantDomain.findAll({
      where: { tenant_id: tenant.id, is_verified: true },
      tenantId: tenant.id,
      attributes: ['id', 'domain', 'type', 'is_primary'],
    }),
    Event.findAll({
      where: { tenant_id: tenant.id, status: 'published' },
      tenantId: tenant.id,
      include: [
        { model: Venue, as: 'venue' },
        { model: EventSession, as: 'sessions' },
        { model: TicketType, as: 'ticketTypes' },
      ],
      order: [['published_at', 'DESC']],
    }),
  ]);

  const tenantJson = tenant.toJSON();
  const events = rawEvents.map((e) => {
    const json = e.toJSON();
    json.tenant = tenantJson;
    return formatEventForPublic(json);
  });

  return {
    ...tenantJson,
    domains,
    events,
  };
}

export async function getTenantDashboardSummary(tenant) {
  // Query di bawah ini otomatis terfilter tenant_id lewat hook registerTenantScope
  const [teamCount, domainCount, activeEventsCount] = await Promise.all([
    Membership.count({ where: { status: 'active' } }),
    TenantDomain.count(),
    Event.count({ where: { status: { [Op.in]: ['published', 'pending_review', 'draft'] } } }),
  ]);

  return {
    tenant: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      description: tenant.description,
      city: tenant.city,
      instagram_url: tenant.instagram_url,
      tiktok_url: tenant.tiktok_url,
      website_url: tenant.website_url,
      whatsapp_contact: tenant.whatsapp_contact,
      primary_color: tenant.primary_color,
      status: tenant.status,
      kyc_status: tenant.kyc_status,
      plan: tenant.plan || null,
    },
    stats: {
      activeTeamMembers: teamCount,
      configuredDomains: domainCount,
      activeEvents: activeEventsCount,
      ticketsSold: 0,  // Akan diisi di Fase 3
    },
  };
}

export async function updateTenantProfile(tenant, payload, actorUserId, req) {
  const allowedFields = {};
  if (payload.name !== undefined) allowedFields.name = payload.name.trim();
  if (payload.description !== undefined) allowedFields.description = payload.description;
  if (payload.city !== undefined) allowedFields.city = payload.city?.trim() || null;
  if (payload.primary_color !== undefined) allowedFields.primary_color = payload.primary_color;
  if (payload.instagram_url !== undefined) allowedFields.instagram_url = payload.instagram_url?.trim() || null;
  if (payload.tiktok_url !== undefined) allowedFields.tiktok_url = payload.tiktok_url?.trim() || null;
  if (payload.website_url !== undefined) allowedFields.website_url = payload.website_url?.trim() || null;
  if (payload.whatsapp_contact !== undefined) allowedFields.whatsapp_contact = payload.whatsapp_contact?.trim() || null;

  await tenant.update(allowedFields);

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.profile_updated',
    targetType: 'Tenant',
    targetId: tenant.id,
    metadata: allowedFields,
    req,
  });

  return tenant;
}

export async function listTenantDomains() {
  // Otomatis memfilter tenant_id dari AsyncLocalStorage tenantContext
  return TenantDomain.findAll({
    order: [
      ['is_primary', 'DESC'],
      ['created_at', 'ASC'],
    ],
  });
}

export async function addTenantDomain(tenant, { domain, type = 'custom' }, actorUserId, req) {
  const cleanDomain = domain.toLowerCase().trim();

  if (type === 'custom' && !tenant.plan?.allow_custom_domain) {
    throw createHttpError(
      403,
      'Paket langganan Anda belum mendukung custom domain. Upgrade ke Pro Organizer.'
    );
  }

  const existing = await TenantDomain.findOne({
    where: { domain: cleanDomain },
    allowCrossTenant: true,
  });
  if (existing) {
    throw createHttpError(409, 'Domain tersebut sudah digunakan.');
  }

  const created = await TenantDomain.create({
    domain: cleanDomain,
    type,
    is_verified: type === 'subdomain',
    is_primary: false,
  });

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.domain_added',
    targetType: 'TenantDomain',
    targetId: created.id,
    metadata: { domain: cleanDomain, type },
    req,
  });

  return created;
}

export async function listTenantMembers() {
  // Otomatis memfilter tenant_id dari AsyncLocalStorage tenantContext
  return Membership.findAll({
    include: [
      { model: User, as: 'user', attributes: ['id', 'name', 'email', 'phone', 'status'] },
      { model: Role, as: 'role', attributes: ['id', 'code', 'name', 'scope'] },
    ],
    order: [['created_at', 'ASC']],
  });
}

export async function inviteTenantMember(
  tenant,
  { email, name, roleCode, expiresAt = null },
  actorUserId,
  req
) {
  const cleanEmail = email.toLowerCase().trim();
  const role = await Role.findOne({ where: { code: roleCode, scope: 'tenant' } });
  if (!role) {
    throw createHttpError(400, 'Role tenant tidak valid.');
  }

  let user = await User.findOne({ where: { email: cleanEmail } });
  if (!user) {
    const tempPassword = await bcrypt.hash('Entrix123!', 10);
    user = await User.create({
      name: name?.trim() || cleanEmail.split('@')[0],
      email: cleanEmail,
      password_hash: tempPassword,
      status: 'active',
    });
  }

  // Cek apakah user sudah punya membership di tenant ini (terfilter otomatis oleh tenantContext)
  const existingMembership = await Membership.findOne({
    where: { user_id: user.id },
  });

  if (existingMembership) {
    await existingMembership.update({
      role_id: role.id,
      status: 'active',
      expires_at: expiresAt || null,
    });
    return existingMembership;
  }

  const membership = await Membership.create({
    user_id: user.id,
    role_id: role.id,
    status: 'active',
    expires_at: expiresAt || null,
  });

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.member_invited',
    targetType: 'Membership',
    targetId: membership.id,
    metadata: { email: cleanEmail, roleCode },
    req,
  });

  return Membership.findByPk(membership.id, {
    include: [
      { model: User, as: 'user', attributes: ['id', 'name', 'email', 'phone', 'status'] },
      { model: Role, as: 'role', attributes: ['id', 'code', 'name', 'scope'] },
    ],
  });
}

export async function updateTenantMember(
  tenant,
  membershipId,
  { roleCode, status },
  actorUserId,
  req
) {
  // Query di bawah wajib terfilter tenant_id; jika ID milik tenant lain, findByPk akan mengembalikan null
  const membership = await Membership.findOne({
    where: { id: Number(membershipId) },
    include: [{ model: Role, as: 'role' }],
  });

  if (!membership) {
    throw createHttpError(404, 'Anggota tim tidak ditemukan pada penyelenggara ini.');
  }

  const updates = {};
  if (roleCode) {
    const role = await Role.findOne({ where: { code: roleCode, scope: 'tenant' } });
    if (!role) {
      throw createHttpError(400, 'Role tenant tidak valid.');
    }
    updates.role_id = role.id;
  }

  if (status) {
    updates.status = status;
  }

  await membership.update(updates);

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.member_updated',
    targetType: 'Membership',
    targetId: membership.id,
    metadata: updates,
    req,
  });

  return Membership.findOne({
    where: { id: membership.id },
    include: [
      { model: User, as: 'user', attributes: ['id', 'name', 'email', 'phone', 'status'] },
      { model: Role, as: 'role', attributes: ['id', 'code', 'name', 'scope'] },
    ],
  });
}
