import { PromoCode, Event } from '../models/index.js';
import { recordAuditLog } from '../utils/auditLogger.js';

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export async function listTenantPromos() {
  return PromoCode.findAll({
    include: [{ model: Event, as: 'event', attributes: ['id', 'title', 'slug'] }],
    order: [['created_at', 'DESC']],
  });
}

export async function createTenantPromo(tenant, payload, actorUserId, req) {
  const cleanCode = String(payload.code || '').toUpperCase().trim();
  const existing = await PromoCode.findOne({ where: { code: cleanCode } });
  if (existing) {
    throw createHttpError(409, `Kode promo '${cleanCode}' sudah digunakan.`);
  }

  let eventId = payload.event_id ? Number(payload.event_id) : null;
  if (eventId) {
    const ev = await Event.findOne({ where: { id: eventId } });
    if (!ev) {
      throw createHttpError(404, 'Event tidak ditemukan pada penyelenggara ini.');
    }
  }

  const promo = await PromoCode.create({
    event_id: eventId,
    code: cleanCode,
    discount_type: payload.discount_type || 'percent',
    discount_value: Number(payload.discount_value),
    max_discount_amount: payload.max_discount_amount ? Number(payload.max_discount_amount) : null,
    min_order_amount: Number(payload.min_order_amount || 0),
    quota: Number(payload.quota || 100),
    applicable_ticket_type_ids: payload.applicable_ticket_type_ids
      ? JSON.stringify(payload.applicable_ticket_type_ids)
      : null,
    valid_from: payload.valid_from ? new Date(payload.valid_from) : null,
    valid_until: payload.valid_until ? new Date(payload.valid_until) : null,
    is_active: payload.is_active !== undefined ? Boolean(payload.is_active) : true,
  });

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.promo_created',
    targetType: 'PromoCode',
    targetId: promo.id,
    metadata: { code: promo.code },
    req,
  });

  return promo;
}

export async function updateTenantPromo(tenant, promoId, payload, actorUserId, req) {
  const promo = await PromoCode.findOne({ where: { id: Number(promoId) } });
  if (!promo) {
    throw createHttpError(404, 'Kode promo tidak ditemukan.');
  }

  const updates = {};
  for (const field of [
    'discount_type',
    'discount_value',
    'max_discount_amount',
    'min_order_amount',
    'quota',
    'is_active',
  ]) {
    if (payload[field] !== undefined) {
      updates[field] = payload[field];
    }
  }

  await promo.update(updates);

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.promo_updated',
    targetType: 'PromoCode',
    targetId: promo.id,
    req,
  });

  return promo;
}

/**
 * Memvalidasi kode promo dan menghitung nominal potongan secara akurat.
 */
export async function validateAndCalculatePromo({
  tenantId,
  eventId,
  code,
  itemsWithTickets,
  subtotalAmount,
  transaction = null,
}) {
  if (!code || !String(code).trim()) {
    return { promo: null, discountAmount: 0 };
  }

  const cleanCode = String(code).toUpperCase().trim();
  const promo = await PromoCode.findOne({
    where: { tenant_id: tenantId, code: cleanCode },
    tenantId,
    transaction,
    ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}),
  });

  if (!promo || !promo.is_active) {
    throw createHttpError(400, `Kode promo '${cleanCode}' tidak ditemukan atau tidak aktif.`);
  }

  if (promo.event_id && Number(promo.event_id) !== Number(eventId)) {
    throw createHttpError(400, `Kode promo '${cleanCode}' tidak berlaku untuk event ini.`);
  }

  const now = new Date();
  if (promo.valid_from && new Date(promo.valid_from) > now) {
    throw createHttpError(400, `Kode promo '${cleanCode}' belum memasuki masa berlaku.`);
  }
  if (promo.valid_until && new Date(promo.valid_until) < now) {
    throw createHttpError(400, `Kode promo '${cleanCode}' sudah kedaluwarsa.`);
  }
  if (Number(promo.used_count) >= Number(promo.quota)) {
    throw createHttpError(400, `Kuota kode promo '${cleanCode}' sudah habis.`);
  }
  if (Number(subtotalAmount) < Number(promo.min_order_amount)) {
    throw createHttpError(
      400,
      `Minimal transaksi untuk promo '${cleanCode}' adalah Rp ${Number(
        promo.min_order_amount
      ).toLocaleString('id-ID')}.`
    );
  }

  let eligibleSubtotal = Number(subtotalAmount);
  if (promo.applicable_ticket_type_ids) {
    try {
      const allowedIds = JSON.parse(promo.applicable_ticket_type_ids).map(Number);
      if (allowedIds.length > 0) {
        eligibleSubtotal = itemsWithTickets
          .filter((item) => allowedIds.includes(Number(item.ticketType.id)))
          .reduce((sum, item) => sum + item.lineSubtotal, 0);

        if (eligibleSubtotal <= 0) {
          throw createHttpError(
            400,
            `Kode promo '${cleanCode}' hanya berlaku untuk kategori tiket tertentu.`
          );
        }
      }
    } catch (err) {
      if (err.statusCode) throw err;
    }
  }

  let discountAmount = 0;
  if (promo.discount_type === 'percent') {
    discountAmount = Math.round((eligibleSubtotal * Number(promo.discount_value)) / 100);
    if (promo.max_discount_amount) {
      discountAmount = Math.min(discountAmount, Number(promo.max_discount_amount));
    }
  } else {
    discountAmount = Math.round(Number(promo.discount_value));
  }

  discountAmount = Math.max(0, Math.min(discountAmount, eligibleSubtotal));

  return { promo, discountAmount };
}
