import { Op } from 'sequelize';
import {
  sequelize,
  Event,
  EventSession,
  TicketType,
  Venue,
  Tenant,
  SubscriptionPlan,
} from '../models/index.js';
import { env } from '../config/env.js';
import { calculateAllInTicketPrice } from '../utils/pricing.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import { saveEventPosterWithOg } from './storageService.js';

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function slugifyTitle(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 180);
}

async function generateUniqueEventSlug(preferredSlugOrTitle, excludeEventId = null) {
  const base = slugifyTitle(preferredSlugOrTitle) || `event-${Date.now()}`;
  let candidate = base;
  let counter = 1;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const existing = await Event.findOne({
      where: {
        slug: candidate,
        ...(excludeEventId ? { id: { [Op.ne]: excludeEventId } } : {}),
      },
      allowCrossTenant: true,
      paranoid: false,
    });
    if (!existing) return candidate;
    counter += 1;
    candidate = `${base}-${counter}`;
  }
}

export function formatEventForPublic(eventInstance) {
  const raw = eventInstance.toJSON ? eventInstance.toJSON() : { ...eventInstance };
  const plan = raw.tenant?.plan || null;

  // Jangan pernah bocorkan URL streaming ke publik sebelum pembelian tiket (Fase 3)
  delete raw.streaming_url;

  const ticketTypes = (raw.ticketTypes || []).map((t) => {
    const remaining = Math.max(0, Number(t.quota) - Number(t.sold_count) - Number(t.reserved_count));
    const pricing = calculateAllInTicketPrice({
      basePrice: t.pricing_type === 'pay_what_you_want' ? t.min_pwyw_price : t.price,
      pricingType: t.pricing_type,
      feePayer: raw.fee_payer || 'buyer',
      plan,
    });

    return {
      ...t,
      remaining_quota: remaining,
      is_sold_out: remaining <= 0,
      pricing,
    };
  });

  const activeTickets = ticketTypes.filter((t) => t.is_active);
  const availablePrices = activeTickets.map((t) => t.pricing.totalBuyerPrice);
  const startingPrice = availablePrices.length > 0 ? Math.min(...availablePrices) : 0;
  const isFreeEvent =
    activeTickets.length > 0 && activeTickets.every((t) => t.pricing_type === 'free');
  const isSoldOut =
    activeTickets.length > 0 && activeTickets.every((t) => t.remaining_quota <= 0);

  const sessions = [...(raw.sessions || [])].sort(
    (a, b) => new Date(a.start_at) - new Date(b.start_at)
  );

  let parsedCustomForm = [];
  if (raw.custom_form_schema) {
    try {
      parsedCustomForm =
        typeof raw.custom_form_schema === 'string'
          ? JSON.parse(raw.custom_form_schema)
          : raw.custom_form_schema;
    } catch {
      parsedCustomForm = [];
    }
  }

  return {
    ...raw,
    sessions,
    ticketTypes,
    custom_form_fields: parsedCustomForm,
    starting_price_all_in: startingPrice,
    is_free_event: isFreeEvent,
    is_sold_out: isSoldOut,
  };
}

// =========================================================================
// OPERASI TENANT (EO) — Terisolasi otomatis oleh registerTenantScope
// =========================================================================

export async function listTenantVenues() {
  return Venue.findAll({ order: [['name', 'ASC']] });
}

export async function createTenantVenue(tenant, payload, actorUserId, req) {
  const venue = await Venue.create({
    name: payload.name.trim(),
    address: payload.address.trim(),
    city: payload.city.trim(),
    province: payload.province?.trim() || null,
    country: payload.country?.trim() || 'Indonesia',
    seating_mode: payload.seating_mode || 'standing',
  });

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.venue_created',
    targetType: 'Venue',
    targetId: venue.id,
    metadata: { name: venue.name, city: venue.city },
    req,
  });

  return venue;
}

export async function listTenantEvents({ status } = {}) {
  const where = {};
  if (status) where.status = status;

  return Event.findAll({
    where,
    include: [
      { model: Venue, as: 'venue' },
      { model: EventSession, as: 'sessions' },
      { model: TicketType, as: 'ticketTypes' },
    ],
    order: [['created_at', 'DESC']],
  });
}

export async function getTenantEventById(eventId) {
  const event = await Event.findOne({
    where: { id: Number(eventId) },
    include: [
      { model: Venue, as: 'venue' },
      { model: EventSession, as: 'sessions' },
      { model: TicketType, as: 'ticketTypes' },
    ],
  });

  if (!event) {
    throw createHttpError(404, 'Event tidak ditemukan pada penyelenggara ini.');
  }
  return event;
}

export async function createTenantEvent(tenant, payload, actorUserId, req) {
  // Pastikan venue milik tenant ini jika dipilih
  let venueId = payload.venue_id ? Number(payload.venue_id) : null;
  if (venueId) {
    const venue = await Venue.findOne({ where: { id: venueId } });
    if (!venue) {
      throw createHttpError(404, 'Venue tidak ditemukan pada penyelenggara ini.');
    }
  } else if (payload.new_venue?.name && payload.new_venue?.city) {
    const createdVenue = await Venue.create({
      name: payload.new_venue.name.trim(),
      address: payload.new_venue.address?.trim() || payload.new_venue.city.trim(),
      city: payload.new_venue.city.trim(),
      province: payload.new_venue.province?.trim() || null,
      seating_mode: payload.new_venue.seating_mode || 'standing',
    });
    venueId = createdVenue.id;
  }

  const slug = await generateUniqueEventSlug(payload.slug || payload.title);

  const createdEvent = await sequelize.transaction(async (t) => {
    const event = await Event.create(
      {
        venue_id: venueId,
        title: payload.title.trim(),
        slug,
        category: payload.category || 'concert',
        event_format: payload.event_format || 'offline',
        description: payload.description.trim(),
        terms_and_conditions: payload.terms_and_conditions || null,
        min_age: payload.min_age ? Number(payload.min_age) : null,
        refund_policy_type: payload.refund_policy_type || 'organizer_cancel_only',
        refund_policy_notes: payload.refund_policy_notes || null,
        timezone: payload.timezone || env.defaultTimezone,
        streaming_url: payload.streaming_url || null,
        custom_form_schema: payload.custom_form_fields
          ? JSON.stringify(payload.custom_form_fields)
          : null,
        fee_payer: payload.fee_payer || 'buyer',
        status: 'draft',
      },
      { transaction: t }
    );

    const sessionsInput =
      Array.isArray(payload.sessions) && payload.sessions.length > 0
        ? payload.sessions
        : [
            {
              title: 'Sesi Utama',
              start_at: payload.start_at || new Date(Date.now() + 30 * 24 * 3600 * 1000),
              end_at: payload.end_at || new Date(Date.now() + 30 * 24 * 3600 * 1000 + 4 * 3600 * 1000),
            },
          ];

    for (let i = 0; i < sessionsInput.length; i += 1) {
      const s = sessionsInput[i];
      await EventSession.create(
        {
          event_id: event.id,
          title: s.title?.trim() || `Sesi ${i + 1}`,
          start_at: new Date(s.start_at),
          end_at: new Date(s.end_at),
          is_recurring: Boolean(s.is_recurring),
          sort_order: i + 1,
        },
        { transaction: t }
      );
    }

    if (Array.isArray(payload.ticket_types)) {
      for (const tt of payload.ticket_types) {
        await TicketType.create(
          {
            event_id: event.id,
            name: tt.name.trim(),
            description: tt.description || null,
            pricing_type: tt.pricing_type || 'paid',
            price: tt.pricing_type === 'free' ? 0 : Number(tt.price || 0),
            min_pwyw_price: Number(tt.min_pwyw_price || 0),
            quota: Number(tt.quota),
            bundle_size: Number(tt.bundle_size || 1),
            max_per_order: Number(tt.max_per_order || 5),
            max_per_user: Number(tt.max_per_user || 10),
            sale_stage: tt.sale_stage || 'normal',
            sales_start_at: tt.sales_start_at ? new Date(tt.sales_start_at) : null,
            sales_end_at: tt.sales_end_at ? new Date(tt.sales_end_at) : null,
          },
          { transaction: t }
        );
      }
    }

    return event;
  });

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.event_created',
    targetType: 'Event',
    targetId: createdEvent.id,
    metadata: { slug: createdEvent.slug, title: createdEvent.title },
    req,
  });

  return getTenantEventById(createdEvent.id);
}

export async function updateTenantEvent(tenant, eventId, payload, actorUserId, req) {
  const event = await getTenantEventById(eventId);

  if (payload.venue_id) {
    const venue = await Venue.findOne({ where: { id: Number(payload.venue_id) } });
    if (!venue) {
      throw createHttpError(404, 'Venue tidak ditemukan pada penyelenggara ini.');
    }
  }

  const updates = {};
  const directFields = [
    'venue_id',
    'title',
    'category',
    'event_format',
    'description',
    'terms_and_conditions',
    'refund_policy_type',
    'refund_policy_notes',
    'timezone',
    'streaming_url',
    'fee_payer',
    'qr_mode',
    'allow_reentry',
  ];

  for (const field of directFields) {
    if (payload[field] !== undefined) {
      updates[field] = payload[field];
    }
  }

  if (payload.min_age !== undefined) {
    updates.min_age = payload.min_age ? Number(payload.min_age) : null;
  }

  if (payload.slug) {
    updates.slug = await generateUniqueEventSlug(payload.slug, event.id);
  }

  if (payload.custom_form_fields !== undefined) {
    updates.custom_form_schema = JSON.stringify(payload.custom_form_fields);
  }

  await sequelize.transaction(async (t) => {
    await event.update(updates, { transaction: t });

    if (Array.isArray(payload.sessions) && payload.sessions.length > 0) {
      await EventSession.destroy({
        where: { event_id: event.id },
        transaction: t,
      });

      for (let i = 0; i < payload.sessions.length; i += 1) {
        const s = payload.sessions[i];
        await EventSession.create(
          {
            event_id: event.id,
            title: s.title?.trim() || `Sesi ${i + 1}`,
            start_at: new Date(s.start_at),
            end_at: new Date(s.end_at),
            is_recurring: Boolean(s.is_recurring),
            sort_order: i + 1,
          },
          { transaction: t }
        );
      }
    }
  });

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.event_updated',
    targetType: 'Event',
    targetId: event.id,
    req,
  });

  return getTenantEventById(event.id);
}

export async function uploadTenantEventPoster(tenant, eventId, fileBuffer, actorUserId, req) {
  const event = await getTenantEventById(eventId);
  const { posterUrl, ogImageUrl } = await saveEventPosterWithOg(fileBuffer);

  await event.update({
    poster_url: posterUrl,
    og_image_url: ogImageUrl,
  });

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.event_poster_uploaded',
    targetType: 'Event',
    targetId: event.id,
    metadata: { posterUrl, ogImageUrl },
    req,
  });

  return getTenantEventById(event.id);
}

export async function addTicketTypeToEvent(tenant, eventId, payload, actorUserId, req) {
  const event = await getTenantEventById(eventId);

  const ticket = await TicketType.create({
    event_id: event.id,
    event_session_id: payload.event_session_id ? Number(payload.event_session_id) : null,
    name: payload.name.trim(),
    description: payload.description || null,
    pricing_type: payload.pricing_type || 'paid',
    price: payload.pricing_type === 'free' ? 0 : Number(payload.price || 0),
    min_pwyw_price: Number(payload.min_pwyw_price || 0),
    quota: Number(payload.quota),
    bundle_size: Number(payload.bundle_size || 1),
    max_per_order: Number(payload.max_per_order || 5),
    max_per_user: Number(payload.max_per_user || 10),
    sale_stage: payload.sale_stage || 'normal',
    sales_start_at: payload.sales_start_at ? new Date(payload.sales_start_at) : null,
    sales_end_at: payload.sales_end_at ? new Date(payload.sales_end_at) : null,
  });

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.ticket_type_created',
    targetType: 'TicketType',
    targetId: ticket.id,
    metadata: { eventId: event.id, name: ticket.name, pricing_type: ticket.pricing_type },
    req,
  });

  return ticket;
}

export async function updateTicketType(tenant, eventId, ticketTypeId, payload, actorUserId, req) {
  await getTenantEventById(eventId);
  const ticket = await TicketType.findOne({
    where: { id: Number(ticketTypeId), event_id: Number(eventId) },
  });

  if (!ticket) {
    throw createHttpError(404, 'Kategori tiket tidak ditemukan.');
  }

  const updates = {};
  for (const field of [
    'name',
    'description',
    'pricing_type',
    'price',
    'min_pwyw_price',
    'quota',
    'bundle_size',
    'max_per_order',
    'max_per_user',
    'sale_stage',
    'is_active',
  ]) {
    if (payload[field] !== undefined) {
      updates[field] = payload[field];
    }
  }

  if (updates.pricing_type === 'free') {
    updates.price = 0;
  }

  await ticket.update(updates);

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.ticket_type_updated',
    targetType: 'TicketType',
    targetId: ticket.id,
    req,
  });

  return ticket;
}

export async function submitEventForReview(tenant, eventId, actorUserId, req) {
  const event = await getTenantEventById(eventId);

  if (!['draft'].includes(event.status)) {
    throw createHttpError(400, 'Hanya event berstatus draft yang dapat diajukan untuk review.');
  }

  const activeTickets = (event.ticketTypes || []).filter((t) => t.is_active);
  if (activeTickets.length === 0) {
    throw createHttpError(400, 'Event wajib memiliki minimal 1 kategori tiket aktif sebelum diajukan.');
  }
  if (!event.sessions || event.sessions.length === 0) {
    throw createHttpError(400, 'Event wajib memiliki minimal 1 jadwal sesi.');
  }

  const hasPaidTickets = activeTickets.some(
    (t) =>
      t.pricing_type === 'paid' ||
      (t.pricing_type === 'pay_what_you_want' && Number(t.min_pwyw_price) > 0)
  );

  // Aturan inti KYC: Event berbayar wajib KYC verified; event gratis boleh tayang dengan batas kuota
  if (hasPaidTickets && tenant.kyc_status !== 'verified') {
    throw createHttpError(
      403,
      'Verifikasi KYC penyelenggara wajib disetujui oleh tim Finance sebelum mengajukan event berbayar. Event gratis tetap dapat diajukan.'
    );
  }

  if (!hasPaidTickets && tenant.kyc_status !== 'verified') {
    const totalQuota = activeTickets.reduce((sum, t) => sum + Number(t.quota), 0);
    if (totalQuota > env.kycRules.freeEventMaxQuotaUnverified) {
      throw createHttpError(
        400,
        `Sebelum KYC terverifikasi, kuota total event gratis dibatasi maksimal ${env.kycRules.freeEventMaxQuotaUnverified} tiket.`
      );
    }

    const activeUnverifiedEvents = await Event.count({
      where: {
        id: { [Op.ne]: event.id },
        status: { [Op.in]: ['pending_review', 'published'] },
      },
    });
    if (activeUnverifiedEvents >= env.kycRules.freeEventMaxActiveUnverified) {
      throw createHttpError(
        400,
        `Sebelum KYC terverifikasi, penyelenggara dibatasi maksimal ${env.kycRules.freeEventMaxActiveUnverified} event gratis aktif.`
      );
    }
  }

  await event.update({
    status: 'pending_review',
    rejection_reason: null,
  });

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.event_submitted_for_review',
    targetType: 'Event',
    targetId: event.id,
    metadata: { hasPaidTickets },
    req,
  });

  return getTenantEventById(event.id);
}

// =========================================================================
// OPERASI ADMIN / MODERATOR PLATFORM
// =========================================================================

export async function listAdminEvents({ status } = {}) {
  const where = {};
  if (status) where.status = status;

  return Event.findAll({
    where,
    allowCrossTenant: true,
    include: [
      { model: Tenant, as: 'tenant', attributes: ['id', 'name', 'slug', 'kyc_status'] },
      { model: Venue, as: 'venue', attributes: ['id', 'name', 'city'] },
      { model: TicketType, as: 'ticketTypes' },
      { model: EventSession, as: 'sessions' },
    ],
    order: [['updated_at', 'DESC']],
  });
}

export async function moderateAdminEvent(
  eventId,
  { decision, rejection_reason, is_featured },
  actorUserId,
  req
) {
  if (!['approve', 'reject'].includes(decision)) {
    throw createHttpError(400, 'Keputusan moderasi harus approve atau reject.');
  }
  if (decision === 'reject' && !rejection_reason?.trim()) {
    throw createHttpError(400, 'Alasan penolakan wajib diisi.');
  }

  const event = await Event.findByPk(eventId, {
    allowCrossTenant: true,
    include: [{ model: Tenant, as: 'tenant' }, { model: TicketType, as: 'ticketTypes' }],
  });
  if (!event) {
    throw createHttpError(404, 'Event tidak ditemukan.');
  }

  const hasPaidTickets = (event.ticketTypes || []).some(
    (t) =>
      t.is_active &&
      (t.pricing_type === 'paid' ||
        (t.pricing_type === 'pay_what_you_want' && Number(t.min_pwyw_price) > 0))
  );

  if (decision === 'approve' && hasPaidTickets && event.tenant?.kyc_status !== 'verified') {
    throw createHttpError(
      400,
      'Event berbayar tidak dapat dipublikasikan karena KYC tenant belum terverifikasi.'
    );
  }

  const updates =
    decision === 'approve'
      ? {
          status: 'published',
          published_at: event.published_at || new Date(),
          rejection_reason: null,
          ...(is_featured !== undefined ? { is_featured: Boolean(is_featured) } : {}),
        }
      : {
          status: 'draft',
          rejection_reason: rejection_reason.trim(),
        };

  await event.update(updates, { allowCrossTenant: true });

  await recordAuditLog({
    actorUserId,
    tenantId: event.tenant_id,
    action: decision === 'approve' ? 'admin.event_approved' : 'admin.event_rejected',
    targetType: 'Event',
    targetId: event.id,
    metadata: { decision, rejection_reason: rejection_reason || null },
    req,
  });

  return Event.findByPk(event.id, {
    allowCrossTenant: true,
    include: [
      { model: Tenant, as: 'tenant', attributes: ['id', 'name', 'slug', 'kyc_status'] },
      { model: Venue, as: 'venue', attributes: ['id', 'name', 'city'] },
      { model: TicketType, as: 'ticketTypes' },
    ],
  });
}

// =========================================================================
// KATALOG PUBLIK & MARKETPLACE
// =========================================================================

export async function listPublicEvents({
  q = '',
  city = '',
  category = '',
  priceType = '',
  featured = '',
  tenantSlug = '',
  dateFrom = '',
  dateTo = '',
  page = 1,
  limit = 12,
} = {}) {
  const where = { status: 'published' };

  if (category) {
    where.category = category;
  }
  if (featured === 'true' || featured === true) {
    where.is_featured = true;
  }
  if (q && q.trim()) {
    const keyword = `%${q.trim()}%`;
    where[Op.or] = [
      { title: { [Op.like]: keyword } },
      { description: { [Op.like]: keyword } },
    ];
  }

  const tenantWhere = { status: 'active' };
  if (tenantSlug) {
    tenantWhere.slug = tenantSlug.toLowerCase().trim();
  }

  const venueInclude = {
    model: Venue,
    as: 'venue',
    required: Boolean(city),
    ...(city ? { where: { city: { [Op.like]: `%${city.trim()}%` } } } : {}),
  };

  const events = await Event.findAll({
    where,
    allowCrossTenant: true,
    include: [
      {
        model: Tenant,
        as: 'tenant',
        where: tenantWhere,
        attributes: ['id', 'name', 'slug', 'primary_color', 'city', 'kyc_status'],
        include: [{ model: SubscriptionPlan, as: 'plan', attributes: ['code', 'name', 'platform_fee_percent', 'platform_fee_fixed'] }],
      },
      venueInclude,
      { model: EventSession, as: 'sessions' },
      { model: TicketType, as: 'ticketTypes' },
    ],
    order: [
      ['is_featured', 'DESC'],
      ['published_at', 'DESC'],
    ],
  });

  let formatted = events.map(formatEventForPublic);

  if (priceType === 'free') {
    formatted = formatted.filter((e) => e.is_free_event);
  } else if (priceType === 'paid') {
    formatted = formatted.filter((e) => !e.is_free_event);
  }

  if (dateFrom) {
    const fromMs = new Date(dateFrom).getTime();
    formatted = formatted.filter((e) =>
      e.sessions.some((s) => new Date(s.start_at).getTime() >= fromMs)
    );
  }
  if (dateTo) {
    const toMs = new Date(`${dateTo}T23:59:59`).getTime();
    formatted = formatted.filter((e) =>
      e.sessions.some((s) => new Date(s.start_at).getTime() <= toMs)
    );
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(limit) || 12));
  const total = formatted.length;
  const startIdx = (pageNum - 1) * pageSize;

  return {
    items: formatted.slice(startIdx, startIdx + pageSize),
    pagination: {
      page: pageNum,
      limit: pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function getPublicEventBySlug(slug) {
  const event = await Event.findOne({
    where: {
      slug: String(slug).toLowerCase().trim(),
      status: { [Op.in]: ['published', 'sales_closed'] },
    },
    allowCrossTenant: true,
    include: [
      {
        model: Tenant,
        as: 'tenant',
        where: { status: 'active' },
        attributes: [
          'id',
          'name',
          'slug',
          'description',
          'primary_color',
          'city',
          'kyc_status',
          'instagram_url',
          'tiktok_url',
          'website_url',
        ],
        include: [
          {
            model: SubscriptionPlan,
            as: 'plan',
            attributes: ['code', 'name', 'platform_fee_percent', 'platform_fee_fixed'],
          },
        ],
      },
      { model: Venue, as: 'venue' },
      { model: EventSession, as: 'sessions' },
      { model: TicketType, as: 'ticketTypes' },
    ],
  });

  if (!event) {
    throw createHttpError(404, 'Event tidak ditemukan atau belum dipublikasikan.');
  }

  return formatEventForPublic(event);
}
