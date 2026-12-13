import crypto from 'node:crypto';
import {
  sequelize,
  CheckInGate,
  GateAssignment,
  Event,
  EventSession,
  User,
  Role,
  Membership,
} from '../models/index.js';
import { env } from '../config/env.js';
import { hashToken } from '../utils/jwt.js';
import { issueSessionTokens } from './authService.js';
import { recordAuditLog } from '../utils/auditLogger.js';

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export async function listEventGatesAndStaff(eventId) {
  const event = await Event.findOne({
    where: { id: Number(eventId) },
    include: [{ model: EventSession, as: 'sessions' }],
  });
  if (!event) {
    throw createHttpError(404, 'Event tidak ditemukan pada penyelenggara ini.');
  }

  const [gates, assignments] = await Promise.all([
    CheckInGate.findAll({
      where: { event_id: event.id },
      order: [['id', 'ASC']],
    }),
    GateAssignment.findAll({
      where: { event_id: event.id },
      include: [
        { model: CheckInGate, as: 'gate', attributes: ['id', 'name', 'gate_type'] },
        { model: User, as: 'user', attributes: ['id', 'name', 'email'] },
      ],
      order: [['created_at', 'DESC']],
    }),
  ]);

  return { event, gates, assignments };
}

export async function createGate(tenant, eventId, payload, actorUserId, req) {
  const event = await Event.findOne({ where: { id: Number(eventId) } });
  if (!event) {
    throw createHttpError(404, 'Event tidak ditemukan pada penyelenggara ini.');
  }

  const gate = await CheckInGate.create({
    event_id: event.id,
    name: payload.name.trim(),
    gate_type: payload.gate_type || 'entry',
    allow_reentry: Boolean(payload.allow_reentry),
    allowed_ticket_type_ids:
      Array.isArray(payload.allowed_ticket_type_ids) && payload.allowed_ticket_type_ids.length > 0
        ? JSON.stringify(payload.allowed_ticket_type_ids.map(Number))
        : null,
    is_active: true,
  });

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.gate_created',
    targetType: 'CheckInGate',
    targetId: gate.id,
    metadata: { eventId: event.id, name: gate.name, gateType: gate.gate_type },
    req,
  });

  return gate;
}

export async function updateGate(tenant, gateId, payload, actorUserId, req) {
  const gate = await CheckInGate.findOne({ where: { id: Number(gateId) } });
  if (!gate) {
    throw createHttpError(404, 'Gerbang tidak ditemukan.');
  }

  const updates = {};
  if (payload.name !== undefined) updates.name = payload.name.trim();
  if (payload.gate_type !== undefined) updates.gate_type = payload.gate_type;
  if (payload.allow_reentry !== undefined) updates.allow_reentry = Boolean(payload.allow_reentry);
  if (payload.is_active !== undefined) updates.is_active = Boolean(payload.is_active);
  if (payload.allowed_ticket_type_ids !== undefined) {
    updates.allowed_ticket_type_ids =
      Array.isArray(payload.allowed_ticket_type_ids) && payload.allowed_ticket_type_ids.length > 0
        ? JSON.stringify(payload.allowed_ticket_type_ids.map(Number))
        : null;
  }

  await gate.update(updates);

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.gate_updated',
    targetType: 'CheckInGate',
    targetId: gate.id,
    req,
  });

  return gate;
}

export async function createGateStaffInvite(tenant, eventId, payload, actorUserId, req) {
  const event = await Event.findOne({
    where: { id: Number(eventId) },
    include: [{ model: EventSession, as: 'sessions' }],
  });
  if (!event) {
    throw createHttpError(404, 'Event tidak ditemukan pada penyelenggara ini.');
  }

  let gateId = payload.gate_id ? Number(payload.gate_id) : null;
  if (gateId) {
    const gate = await CheckInGate.findOne({ where: { id: gateId, event_id: event.id } });
    if (!gate) {
      throw createHttpError(404, 'Gerbang tidak ditemukan untuk event ini.');
    }
  }

  // Otomatis kedaluwarsa 12 jam setelah sesi terakhir event selesai
  let expiresAt;
  if (payload.expires_at) {
    expiresAt = new Date(payload.expires_at);
  } else if (event.sessions && event.sessions.length > 0) {
    const latestEnd = Math.max(...event.sessions.map((s) => new Date(s.end_at).getTime()));
    expiresAt = new Date(Math.max(latestEnd + 12 * 3600 * 1000, Date.now() + 24 * 3600 * 1000));
  } else {
    expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000);
  }

  const rawInviteToken = crypto.randomBytes(24).toString('hex');
  const assignment = await GateAssignment.create({
    event_id: event.id,
    gate_id: gateId,
    staff_name: payload.staff_name.trim(),
    invite_token_hash: hashToken(rawInviteToken),
    status: 'invited',
    expires_at: expiresAt,
  });

  const inviteUrl = `${env.clientUrl}/scanner/invite?token=${rawInviteToken}&tenant=${tenant.slug}`;

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.gate_staff_invited',
    targetType: 'GateAssignment',
    targetId: assignment.id,
    metadata: { eventId: event.id, staffName: assignment.staff_name },
    req,
  });

  return { assignment, inviteUrl, inviteToken: rawInviteToken };
}

export async function revokeGateAssignment(tenant, assignmentId, actorUserId, req) {
  const assignment = await GateAssignment.findOne({ where: { id: Number(assignmentId) } });
  if (!assignment) {
    throw createHttpError(404, 'Penugasan gate staff tidak ditemukan.');
  }

  await sequelize.transaction(async (t) => {
    await assignment.update({ status: 'revoked' }, { transaction: t });

    if (assignment.user_id) {
      // Cabut membership jika user hanya petugas undangan gerbang
      const user = await User.findByPk(assignment.user_id, { transaction: t });
      if (user?.email?.endsWith('@scanner.entrix.local')) {
        await Membership.update(
          { status: 'revoked' },
          {
            where: { user_id: user.id, tenant_id: tenant.id },
            transaction: t,
            tenantId: tenant.id,
          }
        );
      }
    }
  });

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.gate_staff_revoked',
    targetType: 'GateAssignment',
    targetId: assignment.id,
    req,
  });

  return assignment;
}

/**
 * Gate Staff mengklaim link/QR undangan tanpa harus mendaftar akun penuh.
 */
export async function acceptGateStaffInvite({ rawToken, staffName, req }) {
  const tokenHash = hashToken(String(rawToken || '').trim());

  const assignment = await GateAssignment.findOne({
    where: { invite_token_hash: tokenHash },
    allowCrossTenant: true,
    include: [
      { model: Event, as: 'event', attributes: ['id', 'title', 'slug'] },
      { model: CheckInGate, as: 'gate', attributes: ['id', 'name', 'gate_type'] },
    ],
  });

  if (!assignment) {
    throw createHttpError(404, 'Link undangan Gate Staff tidak valid.');
  }
  if (assignment.status === 'revoked') {
    throw createHttpError(403, 'Akses undangan Gate Staff ini telah dicabut oleh penyelenggara.');
  }
  if (new Date(assignment.expires_at) <= new Date()) {
    await assignment.update({ status: 'expired' }, { allowCrossTenant: true });
    throw createHttpError(403, 'Undangan Gate Staff sudah kedaluwarsa karena event telah selesai.');
  }

  const finalName = staffName?.trim() || assignment.staff_name;

  const user = await sequelize.transaction(async (t) => {
    let staffUser = assignment.user_id
      ? await User.findByPk(assignment.user_id, { transaction: t })
      : null;

    if (!staffUser) {
      const gateRole = await Role.findOne({ where: { code: 'gate_staff' }, transaction: t });
      if (!gateRole) {
        throw createHttpError(500, 'Role gate_staff belum tersedia.');
      }

      const uniqueEmail = `staff.${assignment.id}.${crypto.randomBytes(3).toString('hex')}@scanner.entrix.local`;
      staffUser = await User.create(
        {
          name: finalName,
          email: uniqueEmail,
          status: 'active',
        },
        { transaction: t }
      );

      await Membership.create(
        {
          user_id: staffUser.id,
          role_id: gateRole.id,
          tenant_id: assignment.tenant_id,
          status: 'active',
          expires_at: assignment.expires_at,
        },
        { transaction: t, tenantId: assignment.tenant_id }
      );
    } else if (staffName?.trim()) {
      await staffUser.update({ name: finalName }, { transaction: t });
    }

    await assignment.update(
      {
        user_id: staffUser.id,
        staff_name: finalName,
        status: 'active',
      },
      { transaction: t, allowCrossTenant: true }
    );

    return staffUser;
  });

  await recordAuditLog({
    actorUserId: user.id,
    tenantId: assignment.tenant_id,
    action: 'scanner.invite_accepted',
    targetType: 'GateAssignment',
    targetId: assignment.id,
    metadata: { eventId: assignment.event_id, gateId: assignment.gate_id },
    req,
  });

  const session = await issueSessionTokens(user.id, req);
  return {
    ...session,
    assignment: {
      id: assignment.id,
      eventId: assignment.event_id,
      gateId: assignment.gate_id,
      event: assignment.event,
      gate: assignment.gate,
      expiresAt: assignment.expires_at,
    },
  };
}
