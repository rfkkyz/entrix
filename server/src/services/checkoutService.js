import crypto from 'node:crypto';
import { Op } from 'sequelize';
import {
  sequelize,
  Event,
  EventSession,
  Venue,
  TicketType,
  Tenant,
  SubscriptionPlan,
  PromoCode,
  Order,
  OrderItem,
  Payment,
  Ticket,
  User,
} from '../models/index.js';
import { cache } from '../config/redis.js';
import { env } from '../config/env.js';
import {
  hashToken,
  signGuestOrderToken,
  verifyGuestOrderToken,
} from '../utils/jwt.js';
import { calculateAllInTicketPrice, maskIdNumber } from '../utils/pricing.js';
import {
  generateQrSecret,
  encryptQrSecret,
  buildSignedStaticQr,
} from '../utils/qrCrypto.js';
import { validateAndCalculatePromo } from './promoService.js';
import { getPaymentAdapter } from './paymentGateway/index.js';
import { sendETicketNotifications } from './notificationService.js';
import { recordAuditLog } from '../utils/auditLogger.js';

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function generateOrderNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-${datePart}-${rand}`;
}

function generateTicketCode() {
  const rand = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `ENT-${rand}`;
}

/**
 * Melepaskan stok `reserved_count` & kuota promo untuk pesanan yang sudah lewat batas waktu bayar.
 */
export async function expireStaleOrders() {
  const now = new Date();
  const staleOrders = await Order.findAll({
    where: {
      status: 'pending_payment',
      expires_at: { [Op.lte]: now },
    },
    allowCrossTenant: true,
    attributes: ['id', 'tenant_id', 'promo_code_id'],
  });

  for (const stale of staleOrders) {
    await sequelize.transaction(async (t) => {
      const order = await Order.findOne({
        where: { id: stale.id, status: 'pending_payment' },
        allowCrossTenant: true,
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!order) return;

      const items = await OrderItem.findAll({
        where: { order_id: order.id },
        allowCrossTenant: true,
        transaction: t,
      });

      for (const item of items) {
        const ticketType = await TicketType.findOne({
          where: { id: item.ticket_type_id },
          allowCrossTenant: true,
          transaction: t,
          lock: t.LOCK.UPDATE,
        });
        if (ticketType) {
          const nextReserved = Math.max(0, Number(ticketType.reserved_count) - Number(item.quantity));
          await ticketType.update({ reserved_count: nextReserved }, { transaction: t, allowCrossTenant: true });
        }
      }

      if (order.promo_code_id) {
        const promo = await PromoCode.findOne({
          where: { id: order.promo_code_id },
          allowCrossTenant: true,
          transaction: t,
          lock: t.LOCK.UPDATE,
        });
        if (promo && Number(promo.used_count) > 0) {
          await promo.update(
            { used_count: Number(promo.used_count) - 1 },
            { transaction: t, allowCrossTenant: true }
          );
        }
      }

      await order.update({ status: 'expired' }, { transaction: t, allowCrossTenant: true });
      await Payment.update(
        { status: 'expired' },
        { where: { order_id: order.id, status: 'pending' }, transaction: t, allowCrossTenant: true }
      );
    });
  }

  return staleOrders.length;
}

async function loadPublishedEventForCheckout(slug, transaction = null) {
  const event = await Event.findOne({
    where: {
      slug: String(slug).toLowerCase().trim(),
      status: 'published',
    },
    allowCrossTenant: true,
    include: [
      {
        model: Tenant,
        as: 'tenant',
        where: { status: 'active' },
        include: [{ model: SubscriptionPlan, as: 'plan' }],
      },
      { model: Venue, as: 'venue' },
      { model: EventSession, as: 'sessions' },
    ],
    transaction,
  });

  if (!event) {
    throw createHttpError(404, 'Event tidak ditemukan atau penjualan belum dibuka.');
  }
  return event;
}

async function buildComputedOrderItems({ event, items, userId, transaction = null }) {
  if (!Array.isArray(items) || items.length === 0) {
    throw createHttpError(400, 'Pilih minimal 1 kategori tiket.');
  }

  const now = new Date();
  const plan = event.tenant?.plan || null;
  const computed = [];

  for (const reqItem of items) {
    const qty = Number(reqItem.quantity || 0);
    if (qty <= 0 || !Number.isInteger(qty)) {
      throw createHttpError(400, 'Jumlah tiket harus bilangan bulat minimal 1.');
    }

    const ticketType = await TicketType.findOne({
      where: { id: Number(reqItem.ticket_type_id), event_id: event.id, is_active: true },
      allowCrossTenant: true,
      transaction,
      ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}),
    });

    if (!ticketType) {
      throw createHttpError(404, 'Kategori tiket tidak ditemukan atau nonaktif.');
    }

    if (ticketType.sales_start_at && new Date(ticketType.sales_start_at) > now) {
      throw createHttpError(400, `Penjualan tiket '${ticketType.name}' belum dimulai.`);
    }
    if (ticketType.sales_end_at && new Date(ticketType.sales_end_at) < now) {
      throw createHttpError(400, `Penjualan tiket '${ticketType.name}' sudah ditutup.`);
    }
    if (qty > Number(ticketType.max_per_order)) {
      throw createHttpError(
        400,
        `Maksimal pembelian '${ticketType.name}' per transaksi adalah ${ticketType.max_per_order}.`
      );
    }

    if (userId) {
      const existingPurchased = await Ticket.count({
        where: {
          event_id: event.id,
          ticket_type_id: ticketType.id,
          owner_user_id: userId,
          status: { [Op.in]: ['active', 'checked_in'] },
        },
        allowCrossTenant: true,
        transaction,
      });
      const existingUnits = Math.ceil(existingPurchased / Number(ticketType.bundle_size || 1));
      if (existingUnits + qty > Number(ticketType.max_per_user)) {
        throw createHttpError(
          400,
          `Batas maksimal kepemilikan tiket '${ticketType.name}' per akun adalah ${ticketType.max_per_user}.`
        );
      }
    }

    const remaining =
      Number(ticketType.quota) - Number(ticketType.sold_count) - Number(ticketType.reserved_count);
    if (remaining < qty) {
      throw createHttpError(
        409,
        `Stok tiket '${ticketType.name}' tidak mencukupi (tersisa ${Math.max(0, remaining)}).`
      );
    }

    let unitBasePrice = Number(ticketType.price);
    if (ticketType.pricing_type === 'free') {
      unitBasePrice = 0;
    } else if (ticketType.pricing_type === 'pay_what_you_want') {
      const customPrice =
        reqItem.custom_price !== undefined ? Number(reqItem.custom_price) : Number(ticketType.price);
      if (Number.isNaN(customPrice) || customPrice < Number(ticketType.min_pwyw_price)) {
        throw createHttpError(
          400,
          `Nominal bayar untuk '${ticketType.name}' minimal Rp ${Number(
            ticketType.min_pwyw_price
          ).toLocaleString('id-ID')}.`
        );
      }
      unitBasePrice = customPrice;
    }

    const pricing = calculateAllInTicketPrice({
      basePrice: unitBasePrice,
      pricingType: unitBasePrice === 0 ? 'free' : 'paid',
      feePayer: event.fee_payer || 'buyer',
      plan,
    });

    const lineSubtotal = pricing.basePrice * qty;
    const linePlatformFee =
      event.fee_payer === 'buyer' ? pricing.platformFee * qty : 0;

    computed.push({
      ticketType,
      quantity: qty,
      unitBasePrice: pricing.basePrice,
      platformFeePerUnit: event.fee_payer === 'buyer' ? pricing.platformFee : 0,
      lineSubtotal,
      linePlatformFee,
      attendees: Array.isArray(reqItem.attendees) ? reqItem.attendees : [],
    });
  }

  return computed;
}

export async function quoteCheckout({ eventSlug, items, promoCode, userId = null }) {
  await expireStaleOrders();
  const event = await loadPublishedEventForCheckout(eventSlug);
  const computedItems = await buildComputedOrderItems({ event, items, userId });

  const subtotalAmount = computedItems.reduce((sum, i) => sum + i.lineSubtotal, 0);
  const { promo, discountAmount } = await validateAndCalculatePromo({
    tenantId: event.tenant_id,
    eventId: event.id,
    code: promoCode,
    itemsWithTickets: computedItems,
    subtotalAmount,
  });

  // Hitung fee platform proporsional jika ada diskon (untuk tiket gratis/100% diskon, fee = 0)
  const rawPlatformFee = computedItems.reduce((sum, i) => sum + i.linePlatformFee, 0);
  const discountedSubtotal = Math.max(0, subtotalAmount - discountAmount);
  const platformFeeAmount = discountedSubtotal === 0 ? 0 : rawPlatformFee;
  const totalAmount = discountedSubtotal + platformFeeAmount;

  return {
    eventId: event.id,
    eventTitle: event.title,
    feePayer: event.fee_payer,
    subtotalAmount,
    discountAmount,
    platformFeeAmount,
    totalAmount,
    promoCode: promo ? promo.code : null,
    items: computedItems.map((i) => ({
      ticket_type_id: i.ticketType.id,
      name: i.ticketType.name,
      quantity: i.quantity,
      bundle_size: i.ticketType.bundle_size,
      unit_price: i.unitBasePrice,
      platform_fee_per_unit: i.platformFeePerUnit,
      subtotal_amount: i.lineSubtotal,
    })),
  };
}

/**
 * Menerbitkan tiket individual untuk order yang telah lunas (termasuk ekspansi paket bundling).
 */
async function issueTicketsForPaidOrder({ order, event, orderItems, transaction }) {
  const issuedTickets = [];

  for (const item of orderItems) {
    const bundleSize = Math.max(1, Number(item.bundle_size || 1));
    const totalIndividualTickets = Number(item.quantity) * bundleSize;
    let attendees = [];
    if (item.attendees_json) {
      try {
        attendees = JSON.parse(item.attendees_json);
      } catch {
        attendees = [];
      }
    }

    for (let idx = 0; idx < totalIndividualTickets; idx += 1) {
      const attendee = attendees[idx] || {};
      const ticketCode = generateTicketCode();
      const rawQrSecret = generateQrSecret();
      const qrSecretEncrypted = encryptQrSecret(rawQrSecret);
      const { signature } = buildSignedStaticQr({
        ticketCode,
        eventId: event.id,
      });

      const created = await Ticket.create(
        {
          tenant_id: order.tenant_id,
          order_id: order.id,
          order_item_id: item.id,
          event_id: event.id,
          ticket_type_id: item.ticket_type_id,
          owner_user_id: order.user_id || null,
          ticket_code: ticketCode,
          qr_secret_encrypted: qrSecretEncrypted,
          static_qr_signature: signature,
          holder_name: attendee.name?.trim() || order.buyer_name,
          holder_email: attendee.email?.trim() || order.buyer_email,
          holder_phone: attendee.phone?.trim() || order.buyer_phone,
          holder_id_number_masked: attendee.id_number
            ? maskIdNumber(attendee.id_number)
            : null,
          custom_answers_json: attendee.custom_answers
            ? JSON.stringify(attendee.custom_answers)
            : null,
          status: 'active',
        },
        { transaction, tenantId: order.tenant_id }
      );
      issuedTickets.push(created);
    }
  }

  return issuedTickets;
}

export async function createCheckoutOrder({
  eventSlug,
  items,
  promoCode = null,
  buyer,
  paymentMethod = 'qris',
  userId = null,
  req = null,
}) {
  await expireStaleOrders();

  const lockKeys = items.map((i) => `stock_lock:ticket_type:${Number(i.ticket_type_id)}`);
  const acquiredLocks = [];

  try {
    // Kunci distribusi (Redis / fallback in-memory) per kategori tiket
    for (const key of lockKeys) {
      const ok = await cache.acquireLock(key, 15);
      if (!ok) {
        throw createHttpError(409, 'Antrean stok sedang sibuk, silakan coba klik ulang.');
      }
      acquiredLocks.push(key);
    }

    const rawAccessToken = crypto.randomBytes(24).toString('hex');
    const accessTokenHash = hashToken(rawAccessToken);

    const txResult = await sequelize.transaction(async (t) => {
      const event = await loadPublishedEventForCheckout(eventSlug, t);
      const computedItems = await buildComputedOrderItems({
        event,
        items,
        userId,
        transaction: t,
      });

      const subtotalAmount = computedItems.reduce((sum, i) => sum + i.lineSubtotal, 0);
      const { promo, discountAmount } = await validateAndCalculatePromo({
        tenantId: event.tenant_id,
        eventId: event.id,
        code: promoCode,
        itemsWithTickets: computedItems,
        subtotalAmount,
        transaction: t,
      });

      const rawPlatformFee = computedItems.reduce((sum, i) => sum + i.linePlatformFee, 0);
      const discountedSubtotal = Math.max(0, subtotalAmount - discountAmount);
      const platformFeeAmount = discountedSubtotal === 0 ? 0 : rawPlatformFee;
      const totalAmount = discountedSubtotal + platformFeeAmount;
      const isFreeTotal = totalAmount <= 0;

      // Kunci stok (reserved_count += qty) atau langsung sold_count jika gratis
      for (const item of computedItems) {
        if (isFreeTotal) {
          await item.ticketType.update(
            { sold_count: Number(item.ticketType.sold_count) + item.quantity },
            { transaction: t, allowCrossTenant: true }
          );
        } else {
          await item.ticketType.update(
            { reserved_count: Number(item.ticketType.reserved_count) + item.quantity },
            { transaction: t, allowCrossTenant: true }
          );
        }
      }

      if (promo) {
        await promo.update(
          { used_count: Number(promo.used_count) + 1 },
          { transaction: t, allowCrossTenant: true }
        );
      }

      const expiresAt = new Date(Date.now() + env.checkout.lockMinutes * 60 * 1000);
      const order = await Order.create(
        {
          tenant_id: event.tenant_id,
          event_id: event.id,
          user_id: userId || null,
          promo_code_id: promo ? promo.id : null,
          order_number: generateOrderNumber(),
          access_token_hash: accessTokenHash,
          buyer_name: buyer.name.trim(),
          buyer_email: buyer.email.toLowerCase().trim(),
          buyer_phone: buyer.phone.trim(),
          subtotal_amount: subtotalAmount,
          discount_amount: discountAmount,
          platform_fee_amount: platformFeeAmount,
          total_amount: totalAmount,
          fee_payer: event.fee_payer || 'buyer',
          currency: env.defaultCurrency,
          status: isFreeTotal ? 'paid' : 'pending_payment',
          expires_at: expiresAt,
          paid_at: isFreeTotal ? new Date() : null,
        },
        { transaction: t, tenantId: event.tenant_id }
      );

      const createdItems = [];
      for (const item of computedItems) {
        const orderItem = await OrderItem.create(
          {
            tenant_id: event.tenant_id,
            order_id: order.id,
            ticket_type_id: item.ticketType.id,
            ticket_type_name: item.ticketType.name,
            quantity: item.quantity,
            bundle_size: item.ticketType.bundle_size,
            unit_price: item.unitBasePrice,
            platform_fee_per_unit: item.platformFeePerUnit,
            subtotal_amount: item.lineSubtotal,
            attendees_json: item.attendees.length > 0 ? JSON.stringify(item.attendees) : null,
          },
          { transaction: t, tenantId: event.tenant_id }
        );
        createdItems.push(orderItem);
      }

      let paymentRecord;
      let issuedTickets = [];

      if (isFreeTotal) {
        paymentRecord = await Payment.create(
          {
            tenant_id: event.tenant_id,
            order_id: order.id,
            provider: 'sandbox',
            payment_method: 'free',
            external_reference: `FREE-${order.order_number}`,
            idempotency_key: `free-${order.order_number}`,
            amount: 0,
            status: 'paid',
            paid_at: new Date(),
          },
          { transaction: t, tenantId: event.tenant_id }
        );

        issuedTickets = await issueTicketsForPaidOrder({
          order,
          event,
          orderItems: createdItems,
          transaction: t,
        });
      } else {
        const adapter = getPaymentAdapter();
        const charge = await adapter.createCharge({ order, paymentMethod });

        paymentRecord = await Payment.create(
          {
            tenant_id: event.tenant_id,
            order_id: order.id,
            provider: adapter.provider,
            payment_method: paymentMethod,
            external_reference: charge.externalReference,
            amount: totalAmount,
            status: 'pending',
            payment_instruction_json: JSON.stringify(charge.instruction),
          },
          { transaction: t, tenantId: event.tenant_id }
        );
      }

      return { order, event, payment: paymentRecord, issuedTickets };
    });

    if (txResult.issuedTickets.length > 0) {
      await sendETicketNotifications({
        order: txResult.order,
        event: txResult.event,
        tickets: txResult.issuedTickets,
        guestAccessToken: txResult.order.user_id ? null : rawAccessToken,
      });
    }

    await recordAuditLog({
      actorUserId: userId,
      tenantId: txResult.order.tenant_id,
      action: 'checkout.order_created',
      targetType: 'Order',
      targetId: txResult.order.id,
      metadata: {
        orderNumber: txResult.order.order_number,
        totalAmount: txResult.order.total_amount,
        status: txResult.order.status,
      },
      req,
    });

    return {
      order: txResult.order,
      payment: txResult.payment,
      tickets: txResult.issuedTickets,
      guestAccessToken: rawAccessToken,
    };
  } finally {
    await Promise.all(acquiredLocks.map((key) => cache.releaseLock(key)));
  }
}

/**
 * Memproses webhook pembayaran secara idempoten (aman jika dikirim ulang berkali-kali).
 */
export async function processPaymentWebhook({
  provider,
  orderNumber,
  externalReference,
  idempotencyKey,
  paymentStatus,
  rawPayload,
  req = null,
}) {
  const result = await sequelize.transaction(async (t) => {
    const order = await Order.findOne({
      where: { order_number: orderNumber },
      allowCrossTenant: true,
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!order) {
      throw createHttpError(404, `Pesanan ${orderNumber} tidak ditemukan.`);
    }

    const payment = await Payment.findOne({
      where: { order_id: order.id },
      allowCrossTenant: true,
      transaction: t,
      lock: t.LOCK.UPDATE,
      order: [['id', 'DESC']],
    });

    if (!payment) {
      throw createHttpError(404, 'Data pembayaran tidak ditemukan.');
    }

    // Idempotency guard: jika sudah paid atau idempotencyKey sama sudah diproses, kembalikan sukses tanpa duplikasi
    if (
      order.status === 'paid' ||
      payment.status === 'paid' ||
      (idempotencyKey && payment.idempotency_key === idempotencyKey)
    ) {
      const existingTickets = await Ticket.findAll({
        where: { order_id: order.id },
        allowCrossTenant: true,
        transaction: t,
      });
      return { alreadyProcessed: true, order, payment, tickets: existingTickets, event: null };
    }

    if (order.status === 'expired' || order.status === 'cancelled') {
      throw createHttpError(409, `Pesanan ${orderNumber} sudah berstatus ${order.status}.`);
    }

    const event = await Event.findByPk(order.event_id, {
      allowCrossTenant: true,
      include: [{ model: Venue, as: 'venue' }, { model: EventSession, as: 'sessions' }],
      transaction: t,
    });

    const items = await OrderItem.findAll({
      where: { order_id: order.id },
      allowCrossTenant: true,
      transaction: t,
    });

    if (paymentStatus === 'paid') {
      for (const item of items) {
        const ticketType = await TicketType.findOne({
          where: { id: item.ticket_type_id },
          allowCrossTenant: true,
          transaction: t,
          lock: t.LOCK.UPDATE,
        });
        if (ticketType) {
          await ticketType.update(
            {
              reserved_count: Math.max(0, Number(ticketType.reserved_count) - Number(item.quantity)),
              sold_count: Number(ticketType.sold_count) + Number(item.quantity),
            },
            { transaction: t, allowCrossTenant: true }
          );
        }
      }

      const paidAt = new Date();
      await order.update({ status: 'paid', paid_at: paidAt }, { transaction: t, allowCrossTenant: true });
      await payment.update(
        {
          provider: provider || payment.provider,
          external_reference: externalReference || payment.external_reference,
          idempotency_key: idempotencyKey || `paid-${order.order_number}`,
          status: 'paid',
          raw_webhook_json: JSON.stringify(rawPayload),
          paid_at: paidAt,
        },
        { transaction: t, allowCrossTenant: true }
      );

      const issuedTickets = await issueTicketsForPaidOrder({
        order,
        event,
        orderItems: items,
        transaction: t,
      });

      return { alreadyProcessed: false, order, payment, tickets: issuedTickets, event };
    }

    // Pembayaran gagal / kedaluwarsa -> kembalikan stok reserved
    for (const item of items) {
      const ticketType = await TicketType.findOne({
        where: { id: item.ticket_type_id },
        allowCrossTenant: true,
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (ticketType) {
        await ticketType.update(
          {
            reserved_count: Math.max(0, Number(ticketType.reserved_count) - Number(item.quantity)),
          },
          { transaction: t, allowCrossTenant: true }
        );
      }
    }

    if (order.promo_code_id) {
      const promo = await PromoCode.findOne({
        where: { id: order.promo_code_id },
        allowCrossTenant: true,
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (promo && Number(promo.used_count) > 0) {
        await promo.update(
          { used_count: Number(promo.used_count) - 1 },
          { transaction: t, allowCrossTenant: true }
        );
      }
    }

    await order.update(
      { status: paymentStatus === 'expired' ? 'expired' : 'cancelled' },
      { transaction: t, allowCrossTenant: true }
    );
    await payment.update(
      {
        idempotency_key: idempotencyKey || `${paymentStatus}-${order.order_number}`,
        status: paymentStatus === 'expired' ? 'expired' : 'failed',
        raw_webhook_json: JSON.stringify(rawPayload),
      },
      { transaction: t, allowCrossTenant: true }
    );

    return { alreadyProcessed: false, order, payment, tickets: [], event };
  });

  if (!result.alreadyProcessed && result.tickets.length > 0 && result.event) {
    await sendETicketNotifications({
      order: result.order,
      event: result.event,
      tickets: result.tickets,
    });
  }

  await recordAuditLog({
    actorUserId: result.order.user_id || null,
    tenantId: result.order.tenant_id,
    action: `payment.webhook_${paymentStatus}`,
    targetType: 'Order',
    targetId: result.order.id,
    metadata: {
      orderNumber: result.order.order_number,
      alreadyProcessed: result.alreadyProcessed,
    },
    req,
  });

  return result;
}

function hasOrderAccess(order, { userId, accessToken }) {
  const userOwns = userId && order.user_id && Number(order.user_id) === Number(userId);
  const rawTokenOwns = accessToken && hashToken(accessToken) === order.access_token_hash;
  const jwtTokenOwns = accessToken && verifyGuestOrderToken(accessToken, order.order_number);
  return Boolean(userOwns || rawTokenOwns || jwtTokenOwns);
}

function assertOrderOwnership(order, { userId, accessToken }) {
  if (!hasOrderAccess(order, { userId, accessToken })) {
    throw createHttpError(403, 'Anda tidak berhak mengakses pesanan ini.');
  }
}

export async function lookupGuestOrder({ orderNumber, email }) {
  const cleanOrderNumber = String(orderNumber || '').trim().toUpperCase();
  const cleanEmail = String(email || '').trim().toLowerCase();

  const order = await Order.findOne({
    where: {
      order_number: cleanOrderNumber,
      buyer_email: cleanEmail,
    },
    allowCrossTenant: true,
    attributes: ['id', 'order_number', 'status', 'buyer_email'],
  });

  if (!order) {
    throw createHttpError(404, 'Pesanan dengan nomor dan email tersebut tidak ditemukan.');
  }

  return {
    orderNumber: order.order_number,
    status: order.status,
    guestAccessToken: signGuestOrderToken(order.order_number),
  };
}

export async function getOrderDetailForBuyer({ orderNumber, userId = null, accessToken = null }) {
  await expireStaleOrders();

  const order = await Order.scope('withToken').findOne({
    where: { order_number: orderNumber },
    allowCrossTenant: true,
    include: [
      {
        model: Event,
        as: 'event',
        attributes: ['id', 'title', 'slug', 'event_format', 'timezone', 'poster_url', 'og_image_url', 'streaming_url'],
        include: [
          { model: Venue, as: 'venue' },
          { model: EventSession, as: 'sessions' },
          { model: Tenant, as: 'tenant', attributes: ['id', 'name', 'slug', 'whatsapp_contact'] },
        ],
      },
      { model: OrderItem, as: 'items' },
      { model: Payment, as: 'payments' },
      {
        model: Ticket,
        as: 'tickets',
        include: [{ model: TicketType, as: 'ticketType', attributes: ['id', 'name', 'bundle_size'] }],
      },
    ],
  });

  if (!order) {
    throw createHttpError(404, 'Pesanan tidak ditemukan.');
  }

  assertOrderOwnership(order, { userId, accessToken });

  const json = order.toJSON();
  delete json.access_token_hash;

  // Sembunyikan streaming_url sampai pesanan berstatus paid
  if (json.status !== 'paid' && json.event) {
    delete json.event.streaming_url;
  }

  // Tambahkan signed QR string untuk setiap tiket pemilik sah
  if (Array.isArray(json.tickets)) {
    json.tickets = json.tickets.map((t) => ({
      ...t,
      static_qr_payload: buildSignedStaticQr({ ticketCode: t.ticket_code, eventId: t.event_id }).qrString,
    }));
  }

  return json;
}

export async function listMyOrdersAndTickets(userId) {
  await expireStaleOrders();

  const [orders, tickets] = await Promise.all([
    Order.findAll({
      where: { user_id: userId },
      allowCrossTenant: true,
      include: [
        {
          model: Event,
          as: 'event',
          attributes: ['id', 'title', 'slug', 'og_image_url', 'event_format', 'timezone'],
        },
        { model: Payment, as: 'payments', attributes: ['id', 'payment_method', 'status', 'paid_at'] },
      ],
      order: [['created_at', 'DESC']],
    }),
    Ticket.findAll({
      where: { owner_user_id: userId },
      allowCrossTenant: true,
      include: [
        {
          model: Event,
          as: 'event',
          attributes: ['id', 'title', 'slug', 'event_format', 'timezone', 'og_image_url', 'streaming_url'],
          include: [
            { model: Venue, as: 'venue' },
            { model: EventSession, as: 'sessions' },
            { model: Tenant, as: 'tenant', attributes: ['id', 'name', 'slug', 'whatsapp_contact'] },
          ],
        },
        { model: TicketType, as: 'ticketType', attributes: ['id', 'name', 'bundle_size'] },
        { model: Order, as: 'order', attributes: ['id', 'order_number', 'status'] },
      ],
      order: [['created_at', 'DESC']],
    }),
  ]);

  const enrichedTickets = tickets.map((t) => {
    const json = t.toJSON();
    return {
      ...json,
      static_qr_payload: buildSignedStaticQr({
        ticketCode: json.ticket_code,
        eventId: json.event_id,
      }).qrString,
    };
  });

  return { orders, tickets: enrichedTickets };
}

export async function getTicketForPdfDownload({ ticketCode, userId = null, accessToken = null }) {
  const ticket = await Ticket.findOne({
    where: { ticket_code: ticketCode },
    allowCrossTenant: true,
    include: [
      {
        model: Order.scope('withToken'),
        as: 'order',
      },
      {
        model: Event,
        as: 'event',
        include: [{ model: Venue, as: 'venue' }, { model: EventSession, as: 'sessions' }],
      },
      { model: TicketType, as: 'ticketType' },
    ],
  });

  if (!ticket) {
    throw createHttpError(404, 'Tiket tidak ditemukan.');
  }

  const ownsViaTicket = userId && ticket.owner_user_id && Number(ticket.owner_user_id) === Number(userId);
  const ownsViaOrder = ticket.order && hasOrderAccess(ticket.order, { userId, accessToken });

  if (!ownsViaTicket && !ownsViaOrder) {
    throw createHttpError(403, 'Anda tidak berhak mengunduh e-tiket ini.');
  }

  return ticket;
}

export async function listTenantOrders() {
  // Terfilter otomatis tenant_id lewat registerTenantScope
  return Order.findAll({
    include: [
      { model: Event, as: 'event', attributes: ['id', 'title', 'slug'] },
      { model: OrderItem, as: 'items' },
      { model: Payment, as: 'payments', attributes: ['id', 'payment_method', 'status', 'paid_at'] },
    ],
    order: [['created_at', 'DESC']],
  });
}

export async function confirmOrderPaymentByTenant({
  orderId,
  tenantId,
  actorUserId,
  decision = 'paid',
  req = null,
}) {
  const order = await Order.findOne({
    where: { id: orderId, tenant_id: tenantId },
    include: [{ model: Payment, as: 'payments' }],
  });
  if (!order) {
    throw createHttpError(404, 'Pesanan tidak ditemukan pada organisasi Anda.');
  }
  if (order.status !== 'pending_payment') {
    throw createHttpError(400, `Pesanan berstatus '${order.status}' dan tidak dapat dikonfirmasi lagi.`);
  }

  const paymentStatus = decision === 'cancel' ? 'failed' : 'paid';
  const result = await handlePaymentWebhook({
    provider: order.payments?.[0]?.provider || 'sandbox',
    orderNumber: order.order_number,
    paymentStatus,
    externalReference: order.payments?.[0]?.external_reference || `WA-${order.order_number}`,
    req,
  });

  await recordAuditLog({
    actorUserId,
    tenantId,
    action: decision === 'cancel' ? 'tenant.cancel_payment_wa' : 'tenant.confirm_payment_wa',
    targetType: 'Order',
    targetId: order.id,
    metadata: { orderNumber: order.order_number, decision },
    req,
  });

  return result;
}
