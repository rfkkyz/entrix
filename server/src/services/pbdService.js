import crypto from 'node:crypto';
import { sequelize, Event, TicketType, Order, OrderItem } from '../models/index.js';
import { recordAuditLog } from '../utils/auditLogger.js';

const DEFAULT_TRANSLATIONS = {
  id: {
    'nav.home': 'Beranda',
    'nav.events': 'Jelajah Event',
    'nav.check_order': 'Cek Pesanan',
    'nav.login': 'Masuk',
    'nav.register': 'Daftar',
    'hero.cta': 'Cari Tiket Event',
  },
  en: {
    'nav.home': 'Home',
    'nav.events': 'Explore Events',
    'nav.check_order': 'Check Order',
    'nav.login': 'Sign In',
    'nav.register': 'Register',
    'hero.cta': 'Browse Event Tickets',
  },
};

const weatherCache = new Map();

export async function getMonthlyComparisonReport(tenantId) {
  const whereTenant = tenantId ? `AND o.tenant_id = ${Number(tenantId)}` : '';
  const [rows] = await sequelize.query(`
    SELECT
      DATE_FORMAT(o.created_at, '%Y-%m') AS month,
      COUNT(o.id) AS total_orders,
      COALESCE(SUM(o.total_amount), 0) AS revenue,
      LAG(COALESCE(SUM(o.total_amount), 0)) OVER (ORDER BY DATE_FORMAT(o.created_at, '%Y-%m')) AS prev_revenue
    FROM orders o
    WHERE o.status = 'paid' ${whereTenant}
    GROUP BY DATE_FORMAT(o.created_at, '%Y-%m')
    ORDER BY month DESC
    LIMIT 12
  `);

  return rows.map((r) => {
    const rev = Number(r.revenue || 0);
    const prev = r.prev_revenue !== null ? Number(r.prev_revenue) : null;
    const diff = prev !== null ? rev - prev : null;
    const pct = prev && prev > 0 ? Number(((diff / prev) * 100).toFixed(2)) : null;
    return { ...r, revenue: rev, prev_revenue: prev, diff_nominal: diff, diff_percent: pct };
  });
}

export async function getPivotReportByStatus(tenantId) {
  const whereTenant = tenantId ? `WHERE o.tenant_id = ${Number(tenantId)}` : '';
  const [rows] = await sequelize.query(`
    SELECT
      DATE_FORMAT(o.created_at, '%Y-%m') AS month,
      SUM(CASE WHEN o.status = 'paid' THEN o.total_amount ELSE 0 END) AS paid_amount,
      SUM(CASE WHEN o.status = 'pending_payment' THEN o.total_amount ELSE 0 END) AS pending_amount,
      SUM(CASE WHEN o.status IN ('cancelled','expired','refunded') THEN o.total_amount ELSE 0 END) AS cancelled_or_expired_amount,
      COUNT(*) AS total_transactions
    FROM orders o
    ${whereTenant}
    GROUP BY DATE_FORMAT(o.created_at, '%Y-%m')
    ORDER BY month DESC
    LIMIT 12
  `);
  return rows;
}

export async function getWindowTrendReport(tenantId) {
  const whereTenant = tenantId ? `WHERE e.tenant_id = ${Number(tenantId)}` : '';
  const [rows] = await sequelize.query(`
    SELECT
      e.id AS event_id,
      e.tenant_id,
      e.title,
      COALESCE(SUM(tt.sold_count * tt.price), 0) AS estimated_revenue,
      RANK() OVER (PARTITION BY e.tenant_id ORDER BY COALESCE(SUM(tt.sold_count * tt.price), 0) DESC) AS tenant_rank,
      SUM(COALESCE(SUM(tt.sold_count * tt.price), 0)) OVER (PARTITION BY e.tenant_id) AS tenant_total_revenue
    FROM events e
    LEFT JOIN ticket_types tt ON tt.event_id = e.id
    ${whereTenant}
    GROUP BY e.id, e.tenant_id, e.title
    ORDER BY tenant_rank ASC
    LIMIT 50
  `);
  return rows;
}

export async function exportSalesCsv(tenantId) {
  const whereClause = tenantId ? `WHERE tenant_id = ${Number(tenantId)}` : '';
  const [rows] = await sequelize.query(
    `SELECT order_number, event_title, buyer_email_masked, buyer_phone_masked, total_amount, status, created_at
     FROM v_tenant_sales_masked ${whereClause} ORDER BY created_at DESC LIMIT 1000`
  );
  const header = 'order_number,event_title,buyer_email,buyer_phone,total_amount,status,created_at';
  const lines = rows.map((r) =>
    [
      r.order_number,
      `"${String(r.event_title || '').replace(/"/g, '""')}"`,
      r.buyer_email_masked,
      r.buyer_phone_masked,
      r.total_amount,
      r.status,
      new Date(r.created_at).toISOString(),
    ].join(',')
  );
  return [header, ...lines].join('\n');
}

export async function bulkImportTicketTypes({ tenantId, eventId, csvText, userId }) {
  const event = await Event.findOne({ where: { id: eventId, tenant_id: tenantId } });
  if (!event) {
    const err = new Error('Event tidak ditemukan pada tenant ini.');
    err.statusCode = 404;
    throw err;
  }

  const lines = String(csvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const inserted = [];
  const errors = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (i === 0 && line.toLowerCase().startsWith('name,')) continue;
    const [name, priceRaw, quotaRaw] = line.split(',').map((s) => s?.trim());
    const price = Number(priceRaw);
    const quota = Number(quotaRaw);
    if (!name || Number.isNaN(price) || price < 0 || !Number.isInteger(quota) || quota <= 0) {
      errors.push({ line: i + 1, raw: line, reason: 'Format harus: name,price>=0,quota>0' });
      continue;
    }
    const created = await TicketType.create({
      tenant_id: tenantId,
      event_id: event.id,
      name,
      pricing_type: price === 0 ? 'free' : 'paid',
      price,
      quota,
    });
    inserted.push({ id: created.id, name: created.name, price, quota });
  }

  await sequelize.query(
    `INSERT INTO background_jobs (tenant_id, user_id, job_type, payload_json, status, result_json, created_at, updated_at)
     VALUES (?, ?, 'bulk_import_ticket_types', ?, 'completed', ?, NOW(), NOW())`,
    {
      replacements: [
        tenantId,
        userId,
        JSON.stringify({ eventId, totalLines: lines.length }),
        JSON.stringify({ insertedCount: inserted.length, errorCount: errors.length }),
      ],
    }
  );

  return { insertedCount: inserted.length, errorCount: errors.length, inserted, errors };
}

export async function partialRefundOrder({ orderId, tenantId, orderItemId, returnQty, userId, req }) {
  return sequelize.transaction(async (t) => {
    const order = await Order.findOne({
      where: { id: orderId, tenant_id: tenantId },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!order || order.status !== 'paid') {
      const err = new Error('Hanya pesanan lunas milik tenant yang dapat diretur.');
      err.statusCode = 400;
      throw err;
    }

    const item = await OrderItem.findOne({
      where: { id: orderItemId, order_id: order.id },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!item) {
      const err = new Error('Item pesanan tidak ditemukan.');
      err.statusCode = 404;
      throw err;
    }

    const remaining = item.quantity - (item.returned_qty || 0);
    if (returnQty <= 0 || returnQty > remaining) {
      const err = new Error(`Jumlah retur tidak valid (maksimal ${remaining}).`);
      err.statusCode = 400;
      throw err;
    }

    const refundAmount = Number(item.unit_price) * returnQty;
    await item.update(
      {
        returned_qty: (item.returned_qty || 0) + returnQty,
        refund_amount: Number(item.refund_amount || 0) + refundAmount,
      },
      { transaction: t }
    );
    await order.update(
      { refunded_amount: Number(order.refunded_amount || 0) + refundAmount },
      { transaction: t }
    );

    await sequelize.query(
      `UPDATE ticket_types SET sold_count = GREATEST(0, CAST(sold_count AS SIGNED) - ?) WHERE id = ?`,
      { replacements: [returnQty, item.ticket_type_id], transaction: t }
    );
    await sequelize.query(
      `INSERT INTO stock_mutations (tenant_id, ticket_type_id, order_id, mutation_type, qty_change, balance_after, notes, created_at)
       VALUES (?, ?, ?, 'refund', ?, 0, 'Retur sebagian', NOW())`,
      { replacements: [tenantId, item.ticket_type_id, order.id, returnQty], transaction: t }
    );

    await recordAuditLog({
      actorUserId: userId,
      tenantId,
      action: 'order.partial_refund',
      targetType: 'Order',
      targetId: order.id,
      metadata: { orderItemId, returnQty, refundAmount },
      req,
    });

    return { orderId: order.id, refundAmount, returnedQty: returnQty };
  });
}

export async function closeAccountingPeriod({ tenantId = null, periodMonth, userId, notes }) {
  if (!/^\d{4}-\d{2}$/.test(periodMonth || '')) {
    const err = new Error('Format periode harus YYYY-MM (misal 2026-12).');
    err.statusCode = 400;
    throw err;
  }
  await sequelize.query(
    `INSERT INTO closed_periods (tenant_id, period_month, closed_by_user_id, notes, closed_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, NOW(), NOW(), NOW())`,
    { replacements: [tenantId, periodMonth, userId, notes || null] }
  );
  return { periodMonth, closed: true };
}

export async function listClosedPeriods(tenantId = null) {
  const [rows] = await sequelize.query(
    tenantId
      ? `SELECT * FROM closed_periods WHERE tenant_id = ? OR tenant_id IS NULL ORDER BY period_month DESC`
      : `SELECT * FROM closed_periods ORDER BY period_month DESC`,
    tenantId ? { replacements: [tenantId] } : undefined
  );
  return rows;
}

export async function dispatchOutboundWebhook({ tenantId, eventType, targetUrl, payload }) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET || 'entrix_webhook_secret';
  const payloadJson = JSON.stringify(payload);
  const signature = crypto.createHmac('sha256', secret).update(payloadJson).digest('hex');

  const [id] = await sequelize.query(
    `INSERT INTO webhook_deliveries (tenant_id, event_type, target_url, payload_json, signature_hmac, status, attempts, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'pending', 1, NOW(), NOW())`,
    { replacements: [tenantId, eventType, targetUrl, payloadJson, signature] }
  );

  return { deliveryId: id, signatureHmac: signature, status: 'pending' };
}

export async function getTranslations(lang = 'id') {
  const safeLang = lang === 'en' ? 'en' : 'id';
  const [rows] = await sequelize.query(
    `SELECT t_key, t_value FROM i18n_translations WHERE lang = ?`,
    { replacements: [safeLang] }
  );
  if (rows.length > 0) {
    return Object.fromEntries(rows.map((r) => [r.t_key, r.t_value]));
  }
  // Seed default dictionary into DB on first access
  for (const [k, v] of Object.entries(DEFAULT_TRANSLATIONS[safeLang])) {
    await sequelize.query(
      `INSERT IGNORE INTO i18n_translations (lang, t_key, t_value, created_at, updated_at) VALUES (?, ?, ?, NOW(), NOW())`,
      { replacements: [safeLang, k, v] }
    );
  }
  return DEFAULT_TRANSLATIONS[safeLang];
}

export async function getCityWeatherCached(city = 'Jakarta') {
  const key = String(city).toLowerCase().trim();
  const cached = weatherCache.get(key);
  if (cached && Date.now() - cached.ts < 15 * 60 * 1000) {
    return cached.data;
  }
  const fallback = {
    city,
    condition: 'Cerah Berawan',
    tempCelsius: 29,
    source: 'cached-fallback',
    updatedAt: new Date().toISOString(),
  };
  weatherCache.set(key, { ts: Date.now(), data: fallback });
  return fallback;
}
