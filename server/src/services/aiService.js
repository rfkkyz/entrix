import { sequelize, Event } from '../models/index.js';
import { maskPiiText } from '../utils/piiCrypto.js';
import { recordAuditLog } from '../utils/auditLogger.js';

const DAILY_QUOTA_BY_ROLE = {
  super_admin: 200,
  tenant_owner: 100,
  tenant_admin: 100,
  tenant_finance: 80,
  buyer: 30,
  guest: 15,
};

const ALLOWED_AI_TOOLS = new Set([
  'search_events',
  'checkout_guide',
  'query_sales_view',
  'summarize_events',
]);

const FORBIDDEN_SQL_REGEX =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|REPLACE|GRANT|REVOKE|CALL|EXEC|INTO\s+OUTFILE|LOAD_FILE)\b|;|--/i;

const ALLOWED_VIEWS = [
  'v_daily_sales',
  'v_popular_events',
  'v_tenant_sales_masked',
  'v_role_hierarchy',
];

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

function cosineSimilarity(tokensA, tokensB) {
  if (!tokensA.length || !tokensB.length) return 0;
  const freqA = {};
  const freqB = {};
  for (const t of tokensA) freqA[t] = (freqA[t] || 0) + 1;
  for (const t of tokensB) freqB[t] = (freqB[t] || 0) + 1;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (const [k, v] of Object.entries(freqA)) {
    magA += v * v;
    if (freqB[k]) dot += v * freqB[k];
  }
  for (const v of Object.values(freqB)) magB += v * v;
  if (!magA || !magB) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

function getPrimaryRoleCode(user) {
  if (!user) return 'guest';
  if (user.platformRoles?.length) return user.platformRoles[0];
  if (user.tenantMemberships?.length) return user.tenantMemberships[0].roleCode;
  return 'buyer';
}

async function checkAndConsumeDailyQuota(userId, roleCode) {
  const limit = DAILY_QUOTA_BY_ROLE[roleCode] ?? 20;
  if (!userId) return { limit, used: 0 };
  const [rows] = await sequelize.query(
    `SELECT COUNT(*) AS cnt FROM ai_chat_logs WHERE user_id = ? AND DATE(created_at) = CURDATE()`,
    { replacements: [userId] }
  );
  const used = Number(rows[0]?.cnt || 0);
  if (used >= limit) {
    const err = new Error(`Kuota harian Entrix AI (${limit} permintaan/hari) telah tercapai.`);
    err.statusCode = 429;
    throw err;
  }
  return { limit, used };
}

/**
 * Validasi ketat Text-to-SQL: hanya SELECT baca-saja pada view yang diizinkan.
 */
export function buildSafeReadOnlySql(naturalQuestion, tenantId) {
  const q = String(naturalQuestion || '').toLowerCase();
  if (FORBIDDEN_SQL_REGEX.test(q)) {
    const err = new Error('Perintah mutasi SQL diblokir oleh kebijakan keamanan Text-to-SQL.');
    err.statusCode = 403;
    throw err;
  }

  let sql;
  if (q.includes('populer') || q.includes('terlaris') || q.includes('event')) {
    sql = tenantId
      ? `SELECT event_id, title, total_sold, total_quota FROM v_popular_events WHERE tenant_id = ${Number(tenantId)} ORDER BY total_sold DESC LIMIT 10`
      : `SELECT event_id, title, total_sold, total_quota FROM v_popular_events ORDER BY total_sold DESC LIMIT 10`;
  } else if (q.includes('role') || q.includes('peran') || q.includes('hierarki')) {
    sql = `SELECT id, code, name, scope, depth, path FROM v_role_hierarchy ORDER BY depth ASC LIMIT 20`;
  } else {
    sql = tenantId
      ? `SELECT sale_date, total_orders, total_revenue, tickets_sold FROM v_daily_sales WHERE tenant_id = ${Number(tenantId)} ORDER BY sale_date DESC LIMIT 15`
      : `SELECT tenant_id, sale_date, total_orders, total_revenue, tickets_sold FROM v_daily_sales ORDER BY sale_date DESC LIMIT 15`;
  }

  const usesAllowedView = ALLOWED_VIEWS.some((v) => sql.includes(v));
  if (!usesAllowedView || FORBIDDEN_SQL_REGEX.test(sql)) {
    const err = new Error('Query Text-to-SQL tidak memenuhi daftar putih view aman.');
    err.statusCode = 403;
    throw err;
  }
  return sql;
}

export async function runAiAssistant({ prompt, mode = 'qa', tool = 'search_events', user, tenantId, req }) {
  if (tool && !ALLOWED_AI_TOOLS.has(tool)) {
    const err = new Error(`Alat AI '${tool}' tidak terdaftar dalam whitelist.`);
    err.statusCode = 403;
    throw err;
  }

  const roleCode = getPrimaryRoleCode(user);
  await checkAndConsumeDailyQuota(user?.id || null, roleCode);

  const maskedPrompt = maskPiiText(prompt);
  let responseText = '';
  let sqlExecuted = null;
  let sources = [];
  let approvalStatus = 'auto';

  if (mode === 'text_to_sql') {
    sqlExecuted = buildSafeReadOnlySql(maskedPrompt, tenantId);
    const [rows] = await sequelize.query(sqlExecuted);
    sources = rows.slice(0, 10);
    responseText = `Hasil kueri baca-saja (${rows.length} baris) dari view aman berhasil diambil.`;
  } else if (mode === 'semantic') {
    const events = await Event.findAll({
      where: { status: 'published' },
      allowCrossTenant: true,
      attributes: ['id', 'title', 'slug', 'description'],
      limit: 50,
    });
    const qTokens = tokenize(maskedPrompt);
    const ranked = events
      .map((ev) => {
        const docTokens = tokenize(`${ev.title} ${ev.description || ''}`);
        return {
          id: ev.id,
          title: ev.title,
          slug: ev.slug,
          score: Number(cosineSimilarity(qTokens, docTokens).toFixed(4)),
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
    sources = ranked;
    responseText = ranked.length
      ? `Ditemukan ${ranked.length} event paling relevan secara semantik.`
      : 'Belum ada event yang cocok dengan pencarian semantik.';
  } else if (mode === 'summary') {
    const [sales] = await sequelize.query(
      tenantId
        ? `SELECT COALESCE(SUM(total_orders),0) AS orders, COALESCE(SUM(total_revenue),0) AS revenue FROM v_daily_sales WHERE tenant_id = ?`
        : `SELECT COALESCE(SUM(total_orders),0) AS orders, COALESCE(SUM(total_revenue),0) AS revenue FROM v_daily_sales`,
      tenantId ? { replacements: [tenantId] } : undefined
    );
    const row = sales[0] || { orders: 0, revenue: 0 };
    responseText = `Draf ringkasan: Total ${row.orders} pesanan lunas dengan omzet Rp${Number(row.revenue).toLocaleString('id-ID')}. Menunggu persetujuan staf sebelum publikasi.`;
    approvalStatus = 'pending';
    sources = [row];
  } else {
    // Mode Q&A berbasis hak akses
    const events = await Event.findAll({
      where: { status: 'published' },
      allowCrossTenant: true,
      attributes: ['id', 'title', 'slug'],
      limit: 5,
    });
    sources = events.map((e) => ({ id: e.id, title: e.title, slug: e.slug }));
    if (maskedPrompt.toLowerCase().includes('checkout') || maskedPrompt.toLowerCase().includes('tiket')) {
      responseText =
        'Pembeli dapat memesan tiket sebagai tamu tanpa login atau login sebagai member. Stok dikunci otomatis selama masa pembayaran dan E-Ticket QR diterbitkan setelah lunas.';
    } else {
      responseText = `ENTRIX AI (${roleCode}): Saat ini terdapat ${events.length} event aktif yang dipublikasikan. Gunakan pencarian atau pilih event untuk melihat ketersediaan kuota tiket.`;
    }
  }

  const [insertRes] = await sequelize.query(
    `INSERT INTO ai_chat_logs (user_id, tenant_id, role_code, mode, masked_prompt, response_text, sql_executed, sources_json, approval_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
    {
      replacements: [
        user?.id || null,
        tenantId || null,
        roleCode,
        mode,
        maskedPrompt,
        responseText,
        sqlExecuted,
        JSON.stringify(sources),
        approvalStatus,
      ],
    }
  );

  await recordAuditLog({
    actorUserId: user?.id || null,
    tenantId: tenantId || null,
    action: 'AI_CHAT',
    targetType: 'ai_chat_logs',
    targetId: insertRes,
    metadata: { mode, roleCode, maskedPrompt },
    req,
  });

  return {
    id: insertRes,
    mode,
    roleCode,
    maskedPrompt,
    responseText,
    sqlExecuted,
    sources,
    approvalStatus,
  };
}

export async function approveAiDraft(logId, approverUserId, decision) {
  const status = decision === 'approve' ? 'approved' : 'rejected';
  await sequelize.query(
    `UPDATE ai_chat_logs SET approval_status = ?, approved_by = ? WHERE id = ?`,
    { replacements: [status, approverUserId, logId] }
  );
  return { id: Number(logId), approvalStatus: status };
}
