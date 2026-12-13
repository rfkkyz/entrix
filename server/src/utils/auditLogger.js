import crypto from 'node:crypto';
import { Op } from 'sequelize';
import { AuditLog } from '../models/index.js';
import { logger } from './logger.js';

function computeAuditHash({
  prevHash,
  actorUserId,
  tenantId,
  action,
  targetType,
  targetId,
  metadataJson,
  oldValuesJson,
  newValuesJson,
}) {
  const payload = [
    prevHash || 'GENESIS',
    actorUserId ?? '',
    tenantId ?? '',
    action || '',
    targetType || '',
    targetId || '',
    metadataJson || '',
    oldValuesJson || '',
    newValuesJson || '',
  ].join('|');
  return crypto.createHash('sha256').update(payload).digest('hex');
}

/**
 * Mencatat aktivitas penting ke tabel audit_logs dengan rantai hash SHA-256 (tamper-evident).
 */
export async function recordAuditLog({
  actorUserId = null,
  tenantId = null,
  action,
  targetType = null,
  targetId = null,
  metadata = null,
  oldValues = null,
  newValues = null,
  severity = 'info',
  req = null,
}) {
  try {
    const ipAddress =
      req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
      req?.ip ||
      null;
    const userAgent = req?.headers?.['user-agent']?.slice(0, 250) || null;
    const metadataJson = metadata ? JSON.stringify(metadata) : null;
    const oldValuesJson = oldValues ? JSON.stringify(oldValues) : null;
    const newValuesJson = newValues ? JSON.stringify(newValues) : null;

    const lastLog = await AuditLog.findOne({
      where: { curr_hash: { [Op.ne]: null } },
      order: [['id', 'DESC']],
      attributes: ['id', 'curr_hash'],
    });
    const prevHash = lastLog?.curr_hash || 'GENESIS';
    const currHash = computeAuditHash({
      prevHash,
      actorUserId,
      tenantId,
      action,
      targetType,
      targetId: targetId ? String(targetId) : null,
      metadataJson,
      oldValuesJson,
      newValuesJson,
    });

    await AuditLog.create({
      actor_user_id: actorUserId,
      tenant_id: tenantId,
      action,
      target_type: targetType,
      target_id: targetId ? String(targetId) : null,
      metadata_json: metadataJson,
      old_values_json: oldValuesJson,
      new_values_json: newValuesJson,
      severity,
      prev_hash: prevHash,
      curr_hash: currHash,
      ip_address: ipAddress,
      user_agent: userAgent,
    });
  } catch (error) {
    logger.error('Gagal menyimpan AuditLog', {
      action,
      error: error.message,
    });
  }
}

/**
 * Memverifikasi keutuhan rantai hash SHA-256 seluruh baris audit_logs yang memiliki curr_hash.
 */
export async function verifyAuditHashChain() {
  const logs = await AuditLog.findAll({
    where: { curr_hash: { [Op.ne]: null } },
    order: [['id', 'ASC']],
  });

  let expectedPrev = 'GENESIS';
  const brokenIds = [];

  for (const row of logs) {
    const recomputed = computeAuditHash({
      prevHash: row.prev_hash,
      actorUserId: row.actor_user_id,
      tenantId: row.tenant_id,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      metadataJson: row.metadata_json,
      oldValuesJson: row.old_values_json,
      newValuesJson: row.new_values_json,
    });

    if (row.prev_hash !== expectedPrev || row.curr_hash !== recomputed) {
      brokenIds.push(row.id);
    }
    expectedPrev = row.curr_hash;
  }

  return {
    totalChecked: logs.length,
    valid: brokenIds.length === 0,
    brokenIds,
  };
}

/**
 * Mendeteksi anomali keamanan pada audit_logs (gagal login berulang & lonjakan pembatalan).
 */
export async function detectAuditAnomalies() {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const securityEvents = await AuditLog.findAll({
    where: {
      created_at: { [Op.gte]: since },
      action: { [Op.in]: ['auth.login_failed', 'auth.account_locked', 'order.cancelled'] },
    },
    order: [['created_at', 'DESC']],
    limit: 100,
  });

  const failedByIp = {};
  let cancelCount = 0;
  for (const ev of securityEvents) {
    if (ev.action === 'auth.login_failed' || ev.action === 'auth.account_locked') {
      const ip = ev.ip_address || 'unknown';
      failedByIp[ip] = (failedByIp[ip] || 0) + 1;
    } else if (ev.action === 'order.cancelled') {
      cancelCount += 1;
    }
  }

  const suspiciousIps = Object.entries(failedByIp)
    .filter(([, count]) => count >= 5)
    .map(([ip, count]) => ({ ip, failedAttempts: count }));

  return {
    windowHours: 24,
    suspiciousIps,
    recentCancellations: cancelCount,
    hasAnomaly: suspiciousIps.length > 0 || cancelCount >= 10,
  };
}
