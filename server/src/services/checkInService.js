import { Op } from 'sequelize';
import {
  sequelize,
  Event,
  EventSession,
  Ticket,
  TicketType,
  Order,
  User,
  CheckInGate,
  GateAssignment,
  ScannerDevice,
  CheckInLog,
} from '../models/index.js';
import { decryptQrSecret } from '../utils/qrCrypto.js';
import {
  buildDynamicQrPayload,
  parseScannedQrInput,
  verifyDynamicQrPayload,
} from '../utils/totpQr.js';
import { hashToken, verifyGuestOrderToken } from '../utils/jwt.js';
import { recordAuditLog } from '../utils/auditLogger.js';

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function getDateKeyInTimezone(dateInput, timezone = 'Asia/Jakarta') {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: timezone,
  }).format(new Date(dateInput));
}

function formatTimeIndo(dateInput, timezone = 'Asia/Jakarta') {
  if (!dateInput) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: timezone,
  }).format(new Date(dateInput));
}

/**
 * Mengambil payload QR Dinamis (TOTP 30 detik) untuk pemilik sah tiket.
 */
export async function getDynamicQrForOwner({ ticketCode, userId = null, accessToken = null }) {
  const ticket = await Ticket.scope('withSecret').findOne({
    where: { ticket_code: ticketCode },
    allowCrossTenant: true,
    include: [
      { model: Order.scope('withToken'), as: 'order' },
      { model: Event, as: 'event', attributes: ['id', 'title', 'qr_mode', 'timezone'] },
      { model: TicketType, as: 'ticketType', attributes: ['id', 'name', 'bundle_size'] },
    ],
  });

  if (!ticket) {
    throw createHttpError(404, 'Tiket tidak ditemukan.');
  }

  const ownsViaUser =
    userId &&
    ((ticket.owner_user_id && Number(ticket.owner_user_id) === Number(userId)) ||
      (ticket.order?.user_id && Number(ticket.order.user_id) === Number(userId)));
  const ownsViaGuestToken =
    accessToken &&
    ticket.order &&
    (hashToken(accessToken) === ticket.order.access_token_hash ||
      verifyGuestOrderToken(accessToken, ticket.order.order_number));

  if (!ownsViaUser && !ownsViaGuestToken) {
    throw createHttpError(403, 'Anda tidak berhak melihat QR rahasia tiket ini.');
  }

  const rawSecret = decryptQrSecret(ticket.qr_secret_encrypted);
  const dynamic = buildDynamicQrPayload({
    ticketCode: ticket.ticket_code,
    rawSecret,
  });

  return {
    ticketCode: ticket.ticket_code,
    status: ticket.status,
    qrMode: ticket.event?.qr_mode || 'dynamic_with_pdf_fallback',
    qrString: dynamic.qrString,
    timeWindow: dynamic.timeWindow,
    secondsRemaining: dynamic.secondsRemaining,
    windowSeconds: dynamic.windowSeconds,
    // Secret diberikan hanya kepada pemilik sah agar UI bisa rotasi QR tiap 30 detik offline/stabil
    totpSecret: rawSecret,
  };
}

/**
 * Mengambil daftar event & gerbang yang boleh diakses oleh staf scanner saat ini.
 */
export async function listScannerEvents(tenant, user) {
  const isManager = user.hasTenantPermission('tenant.event.manage', tenant.id);

  let assignedEventIds = null;
  let assignedGateIds = null;

  if (!isManager) {
    const assignments = await GateAssignment.findAll({
      where: {
        user_id: user.id,
        status: 'active',
        expires_at: { [Op.gt]: new Date() },
      },
    });

    if (assignments.length > 0) {
      assignedEventIds = [...new Set(assignments.map((a) => a.event_id))];
      const explicitGates = assignments.map((a) => a.gate_id).filter(Boolean);
      if (explicitGates.length > 0) {
        assignedGateIds = explicitGates;
      }
    }
  }

  const events = await Event.findAll({
    where: {
      ...(assignedEventIds ? { id: { [Op.in]: assignedEventIds } } : {}),
      status: { [Op.in]: ['published', 'sales_closed'] },
    },
    include: [
      { model: EventSession, as: 'sessions' },
      {
        model: CheckInGate,
        as: 'gates',
        where: {
          is_active: true,
          ...(assignedGateIds ? { id: { [Op.in]: assignedGateIds } } : {}),
        },
        required: false,
      },
    ],
    order: [['created_at', 'DESC']],
  });

  return events;
}

/**
 * Validasi & eksekusi scan check-in / penukaran gelang / re-entry.
 */
export async function processCheckInScan({
  tenant,
  eventId,
  gateId,
  qrString = null,
  ticketCode: directTicketCode = null,
  action = null,
  activeSessionId = null,
  strictDayCheck = false,
  manualLookup = false,
  clientScanId = null,
  isOfflineScan = false,
  scannedAt = null,
  staffUserId = null,
  scannerDeviceId = null,
  req = null,
}) {
  const scanTime = scannedAt ? new Date(scannedAt) : new Date();

  if (clientScanId) {
    const existingLog = await CheckInLog.findOne({
      where: { client_scan_id: clientScanId },
    });
    if (existingLog) {
      return {
        alreadySynced: true,
        result: existingLog.result,
        message: existingLog.notes || `Scan sudah tersinkron (${existingLog.result}).`,
        log: existingLog,
      };
    }
  }

  const gate = await CheckInGate.findOne({
    where: { id: Number(gateId), event_id: Number(eventId), is_active: true },
  });
  if (!gate) {
    throw createHttpError(404, 'Gerbang check-in tidak ditemukan atau tidak aktif.');
  }

  const effectiveAction =
    action || (gate.gate_type === 'wristband_redeem' ? 'wristband_redeem' : 'checkin');

  const parsedInput = qrString
    ? parseScannedQrInput(qrString)
    : { mode: 'manual_code', ticketCode: String(directTicketCode || '').trim().toUpperCase() };

  const outcome = await sequelize.transaction(async (t) => {
    let ticket = null;
    if (parsedInput.ticketCode) {
      ticket = await Ticket.scope('withSecret').findOne({
        where: { ticket_code: parsedInput.ticketCode },
        allowCrossTenant: true,
        include: [
          {
            model: Event,
            as: 'event',
            include: [{ model: EventSession, as: 'sessions' }],
          },
          { model: TicketType, as: 'ticketType' },
          { model: CheckInGate, as: 'lastCheckInGate', attributes: ['id', 'name'] },
          { model: CheckInGate, as: 'wristbandGate', attributes: ['id', 'name'] },
        ],
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
    }

    async function writeLog(resultCode, notes) {
      return CheckInLog.create(
        {
          event_id: Number(eventId),
          ticket_id: ticket?.id || null,
          ticket_code: parsedInput.ticketCode || ticket?.ticket_code || null,
          gate_id: gate.id,
          staff_user_id: staffUserId,
          scanner_device_id: scannerDeviceId,
          action: effectiveAction,
          result: resultCode,
          client_scan_id: clientScanId || null,
          is_offline_scan: Boolean(isOfflineScan),
          scanned_at: scanTime,
          synced_at: new Date(),
          notes,
        },
        { transaction: t }
      );
    }

    // 1. Tiket tidak ditemukan
    if (!ticket) {
      const log = await writeLog('invalid', 'Tiket tidak ditemukan di sistem.');
      return { result: 'invalid', message: 'TIDAK VALID: Kode tiket tidak dikenal.', log };
    }

    // 2. Salah tenant atau salah event
    if (
      Number(ticket.tenant_id) !== Number(tenant.id) ||
      Number(ticket.event_id) !== Number(eventId)
    ) {
      const log = await writeLog(
        'wrong_event',
        `Tiket milik event '${ticket.event?.title || ticket.event_id}', bukan event ini.`
      );
      return {
        result: 'wrong_event',
        message: `SALAH EVENT: Tiket ini untuk "${ticket.event?.title || 'event lain'}".`,
        log,
      };
    }

    // 3. Verifikasi keaslian QR (TOTP Dinamis atau Statis Bertanda Tangan)
    if (parsedInput.mode === 'dynamic_totp') {
      const rawSecret = decryptQrSecret(ticket.qr_secret_encrypted);
      const totpCheck = verifyDynamicQrPayload({
        qrString: parsedInput.raw,
        rawSecret,
        timestampMs: scanTime.getTime(),
        toleranceWindows: 1,
      });
      if (!totpCheck.valid) {
        const msg =
          totpCheck.reason === 'EXPIRED_WINDOW'
            ? 'TIDAK VALID: QR Dinamis sudah kedaluwarsa (kemungkinan screenshot lama).'
            : 'TIDAK VALID: Tanda tangan QR Dinamis tidak cocok.';
        const log = await writeLog('invalid', msg);
        return { result: 'invalid', message: msg, log };
      }
    } else if (parsedInput.mode === 'static_signed') {
      if (ticket.event?.qr_mode === 'dynamic_only') {
        const msg = 'TIDAK VALID: Event ini hanya menerima QR Dinamis dari aplikasi/web.';
        const log = await writeLog('invalid', msg);
        return { result: 'invalid', message: msg, log };
      }
      if (!parsedInput.staticValid) {
        const msg = 'TIDAK VALID: Tanda tangan QR statis tidak sah.';
        const log = await writeLog('invalid', msg);
        return { result: 'invalid', message: msg, log };
      }
    } else if (!manualLookup) {
      // Kode manual hanya boleh via endpoint pencarian manual / input petugas yang terotorisasi
      if (ticket.event?.qr_mode === 'dynamic_only' && !isOfflineScan) {
        // Petugas tetap dapat input manual bila HP pembeli mati jika mode manualLookup aktif
      }
    }

    // 4. Status tiket bukan active / checked_in (mis. transferred, cancelled, refunded)
    if (!['active', 'checked_in'].includes(ticket.status)) {
      const msg = `TIDAK VALID: Tiket berstatus ${ticket.status}.`;
      const log = await writeLog('invalid', msg);
      return { result: 'invalid', message: msg, log };
    }

    // 5. Cek pembatasan kategori tiket pada gerbang
    if (gate.allowed_ticket_type_ids) {
      try {
        const allowedIds = JSON.parse(gate.allowed_ticket_type_ids).map(Number);
        if (allowedIds.length > 0 && !allowedIds.includes(Number(ticket.ticket_type_id))) {
          const msg = `SALAH GERBANG: Kategori "${ticket.ticketType?.name}" tidak diizinkan masuk melalui ${gate.name}.`;
          const log = await writeLog('wrong_gate', msg);
          return { result: 'wrong_gate', message: msg, log };
        }
      } catch {
        // Abaikan jika JSON corrupt
      }
    }

    // 6. Cek kesesuaian hari/sesi (SALAH HARI)
    if (activeSessionId && ticket.ticketType?.event_session_id) {
      if (Number(ticket.ticketType.event_session_id) !== Number(activeSessionId)) {
        const msg = `SALAH HARI: Tiket "${ticket.ticketType.name}" tidak berlaku untuk sesi ini.`;
        const log = await writeLog('wrong_day', msg);
        return { result: 'wrong_day', message: msg, log };
      }
    } else if (strictDayCheck && ticket.event?.sessions?.length > 0) {
      const tz = ticket.event.timezone || 'Asia/Jakarta';
      const scanDay = getDateKeyInTimezone(scanTime, tz);
      const validDays = ticket.event.sessions.map((s) => getDateKeyInTimezone(s.start_at, tz));
      if (!validDays.includes(scanDay)) {
        const msg = `SALAH HARI: Jadwal acara tidak berlangsung pada tanggal ${scanDay}.`;
        const log = await writeLog('wrong_day', msg);
        return { result: 'wrong_day', message: msg, log };
      }
    }

    // 7. Proses aksi spesifik: Penukaran Gelang, Re-entry, atau Check-in Masuk
    if (effectiveAction === 'wristband_redeem') {
      if (ticket.wristband_redeemed_at) {
        const timeStr = formatTimeIndo(ticket.wristband_redeemed_at, ticket.event?.timezone);
        const gateName = ticket.wristbandGate?.name || `Gerbang #${ticket.wristband_redeemed_gate_id}`;
        const resultCode = isOfflineScan ? 'conflict' : 'already_used';
        const msg = `SUDAH DITUKAR: Gelang sudah ditukar pada ${timeStr} di ${gateName}.`;
        const log = await writeLog(resultCode, msg);
        return {
          result: resultCode,
          message: msg,
          firstScanInfo: { at: ticket.wristband_redeemed_at, gateName },
          ticket: {
            ticket_code: ticket.ticket_code,
            holder_name: ticket.holder_name,
            ticket_type_name: ticket.ticketType?.name,
          },
          log,
        };
      }

      await ticket.update(
        {
          wristband_redeemed_at: scanTime,
          wristband_redeemed_gate_id: gate.id,
        },
        { transaction: t }
      );
      const log = await writeLog('valid', `Gelang berhasil ditukar di ${gate.name}.`);
      return {
        result: 'valid',
        message: `VALID: Gelang untuk ${ticket.holder_name} (${ticket.ticketType?.name}) berhasil ditukar!`,
        ticket: {
          ticket_code: ticket.ticket_code,
          holder_name: ticket.holder_name,
          ticket_type_name: ticket.ticketType?.name,
        },
        log,
      };
    }

    if (effectiveAction === 'reentry_out' || effectiveAction === 'reentry_in') {
      if (!gate.allow_reentry && !ticket.event?.allow_reentry) {
        const msg = `SALAH GERBANG: ${gate.name} tidak mengizinkan akses masuk-keluar (re-entry).`;
        const log = await writeLog('wrong_gate', msg);
        return { result: 'wrong_gate', message: msg, log };
      }

      if (effectiveAction === 'reentry_out') {
        if (ticket.status !== 'checked_in' || ticket.reentry_state === 'outside') {
          const msg = 'TIDAK VALID: Pengunjung belum check-in atau sudah tercatat berada di luar.';
          const log = await writeLog('invalid', msg);
          return { result: 'invalid', message: msg, log };
        }
        await ticket.update(
          { reentry_state: 'outside', last_checkin_gate_id: gate.id },
          { transaction: t }
        );
        const log = await writeLog('valid', `Keluar sementara (re-entry out) melalui ${gate.name}.`);
        return {
          result: 'valid',
          message: `VALID: ${ticket.holder_name} tercatat keluar sementara di ${gate.name}.`,
          ticket: {
            ticket_code: ticket.ticket_code,
            holder_name: ticket.holder_name,
            ticket_type_name: ticket.ticketType?.name,
          },
          log,
        };
      }

      // reentry_in
      if (ticket.status !== 'checked_in' || ticket.reentry_state !== 'outside') {
        const msg = 'SUDAH DIPAKAI: Pengunjung tercatat masih berada di dalam area.';
        const log = await writeLog('already_used', msg);
        return { result: 'already_used', message: msg, log };
      }
      await ticket.update(
        { reentry_state: 'inside', last_checkin_gate_id: gate.id },
        { transaction: t }
      );
      const log = await writeLog('valid', `Masuk kembali (re-entry in) melalui ${gate.name}.`);
      return {
        result: 'valid',
        message: `VALID: Selamat datang kembali ${ticket.holder_name} di ${gate.name}!`,
        ticket: {
          ticket_code: ticket.ticket_code,
          holder_name: ticket.holder_name,
          ticket_type_name: ticket.ticketType?.name,
        },
        log,
      };
    }

    // Default: Check-in masuk utama
    if (ticket.status === 'checked_in') {
      const timeStr = formatTimeIndo(ticket.checked_in_at, ticket.event?.timezone);
      const gateName = ticket.lastCheckInGate?.name || `Gerbang #${ticket.last_checkin_gate_id}`;
      const resultCode = isOfflineScan ? 'conflict' : 'already_used';
      const msg = isOfflineScan
        ? `KONFLIK OFFLINE: Tiket ${ticket.ticket_code} sudah lebih dulu dipakai pada ${timeStr} di ${gateName}.`
        : `SUDAH DIPAKAI: Tiket sudah di-scan pada ${timeStr} di ${gateName}.`;

      const log = await writeLog(resultCode, msg);
      return {
        result: resultCode,
        message: msg,
        firstScanInfo: { at: ticket.checked_in_at, gateName },
        ticket: {
          ticket_code: ticket.ticket_code,
          holder_name: ticket.holder_name,
          ticket_type_name: ticket.ticketType?.name,
        },
        log,
      };
    }

    await ticket.update(
      {
        status: 'checked_in',
        checked_in_at: scanTime,
        last_checkin_gate_id: gate.id,
        reentry_state: 'inside',
      },
      { transaction: t }
    );

    const log = await writeLog('valid', `Check-in valid di ${gate.name}.`);
    return {
      result: 'valid',
      message: `VALID: Selamat datang ${ticket.holder_name} (${ticket.ticketType?.name})!`,
      ticket: {
        ticket_code: ticket.ticket_code,
        holder_name: ticket.holder_name,
        holder_id_number_masked: ticket.holder_id_number_masked,
        ticket_type_name: ticket.ticketType?.name,
      },
      log,
    };
  });

  return outcome;
}

/**
 * Pencarian manual di gerbang untuk pengunjung yang HP-nya mati (nama / email / kode tiket / no pesanan).
 */
export async function searchTicketsManual(eventId, query) {
  const clean = String(query || '').trim();
  if (clean.length < 2) return [];

  const like = `%${clean}%`;
  const tickets = await Ticket.findAll({
    where: {
      event_id: Number(eventId),
      status: { [Op.in]: ['active', 'checked_in'] },
      [Op.or]: [
        { ticket_code: { [Op.like]: like } },
        { holder_name: { [Op.like]: like } },
        { holder_email: { [Op.like]: like } },
      ],
    },
    include: [
      { model: TicketType, as: 'ticketType', attributes: ['id', 'name'] },
      { model: Order, as: 'order', attributes: ['id', 'order_number'] },
    ],
    limit: 20,
    order: [['holder_name', 'ASC']],
  });

  // Juga cari berdasarkan nomor pesanan bila cocok
  if (tickets.length === 0) {
    const orders = await Order.findAll({
      where: { event_id: Number(eventId), order_number: { [Op.like]: like } },
      attributes: ['id'],
      limit: 5,
    });
    if (orders.length > 0) {
      return Ticket.findAll({
        where: {
          event_id: Number(eventId),
          order_id: { [Op.in]: orders.map((o) => o.id) },
          status: { [Op.in]: ['active', 'checked_in'] },
        },
        include: [
          { model: TicketType, as: 'ticketType', attributes: ['id', 'name'] },
          { model: Order, as: 'order', attributes: ['id', 'order_number'] },
        ],
        limit: 20,
      });
    }
  }

  return tickets;
}

/**
 * Mengunduh bundel tiket terenkripsi/lokal untuk disimpan ke IndexedDB (Dexie) sebelum mode offline.
 */
export async function getOfflineTicketBundle(tenant, eventId) {
  const event = await Event.findOne({
    where: { id: Number(eventId) },
    include: [{ model: EventSession, as: 'sessions' }],
  });
  if (!event) {
    throw createHttpError(404, 'Event tidak ditemukan.');
  }

  const tickets = await Ticket.scope('withSecret').findAll({
    where: {
      event_id: event.id,
      status: { [Op.in]: ['active', 'checked_in'] },
    },
    include: [
      { model: TicketType, as: 'ticketType', attributes: ['id', 'name', 'event_session_id'] },
      { model: Order, as: 'order', attributes: ['order_number'] },
    ],
  });

  return {
    event: {
      id: event.id,
      title: event.title,
      qr_mode: event.qr_mode,
      allow_reentry: event.allow_reentry,
      timezone: event.timezone,
      sessions: event.sessions,
    },
    downloadedAt: new Date().toISOString(),
    tickets: tickets.map((t) => ({
      ticket_code: t.ticket_code,
      event_id: t.event_id,
      ticket_type_id: t.ticket_type_id,
      ticket_type_name: t.ticketType?.name || '',
      event_session_id: t.ticketType?.event_session_id || null,
      order_number: t.order?.order_number || '',
      holder_name: t.holder_name,
      holder_email: t.holder_email,
      holder_id_number_masked: t.holder_id_number_masked,
      status: t.status,
      checked_in_at: t.checked_in_at,
      wristband_redeemed_at: t.wristband_redeemed_at,
      reentry_state: t.reentry_state,
      qr_secret: decryptQrSecret(t.qr_secret_encrypted),
    })),
  };
}

/**
 * Menyinkronkan batch scan offline dari IndexedDB (Dexie) ke server dan mendeteksi konflik multi-perangkat.
 */
export async function syncOfflineScans(
  tenant,
  { eventId, gateId, deviceUid, deviceName, scans = [] },
  staffUserId,
  req
) {
  let device = null;
  if (deviceUid) {
    const [found] = await ScannerDevice.findOrCreate({
      where: { device_uid: String(deviceUid) },
      defaults: {
        tenant_id: tenant.id,
        event_id: Number(eventId),
        gate_id: gateId ? Number(gateId) : null,
        user_id: staffUserId,
        device_uid: String(deviceUid),
        device_name: deviceName || 'Scanner Device',
        last_sync_at: new Date(),
      },
    });
    device = found;
    await device.update({ last_sync_at: new Date(), gate_id: gateId ? Number(gateId) : found.gate_id });
  }

  // Urutkan scan berdasarkan waktu scan di perangkat
  const ordered = [...scans].sort(
    (a, b) => new Date(a.scannedAt).getTime() - new Date(b.scannedAt).getTime()
  );

  const results = [];
  const conflicts = [];

  for (const scan of ordered) {
    const res = await processCheckInScan({
      tenant,
      eventId: scan.eventId || eventId,
      gateId: scan.gateId || gateId,
      qrString: scan.qrString || null,
      ticketCode: scan.ticketCode || null,
      action: scan.action || 'checkin',
      clientScanId: scan.clientScanId,
      isOfflineScan: true,
      scannedAt: scan.scannedAt,
      staffUserId,
      scannerDeviceId: device?.id || null,
      req,
    });

    results.push({ clientScanId: scan.clientScanId, ...res });
    if (res.result === 'conflict') {
      conflicts.push({ clientScanId: scan.clientScanId, ...res });
    }
  }

  await recordAuditLog({
    actorUserId: staffUserId,
    tenantId: tenant.id,
    action: 'scanner.offline_synced',
    targetType: 'Event',
    targetId: eventId,
    metadata: { totalScans: ordered.length, conflictsCount: conflicts.length },
    req,
  });

  return {
    syncedCount: results.length,
    conflictsCount: conflicts.length,
    conflicts,
    results,
  };
}

/**
 * Statistik real-time Dashboard Check-in Live untuk penyelenggara (EO).
 */
export async function getLiveCheckInStats(eventId) {
  const event = await Event.findOne({
    where: { id: Number(eventId) },
    include: [{ model: CheckInGate, as: 'gates' }],
  });
  if (!event) {
    throw createHttpError(404, 'Event tidak ditemukan.');
  }

  const [totalActiveAndCheckedIn, checkedInCount, wristbandCount, logs] = await Promise.all([
    Ticket.count({
      where: { event_id: event.id, status: { [Op.in]: ['active', 'checked_in'] } },
    }),
    Ticket.count({
      where: { event_id: event.id, status: 'checked_in' },
    }),
    Ticket.count({
      where: { event_id: event.id, wristband_redeemed_at: { [Op.ne]: null } },
    }),
    CheckInLog.findAll({
      where: { event_id: event.id },
      include: [
        { model: CheckInGate, as: 'gate', attributes: ['id', 'name', 'gate_type'] },
        { model: User, as: 'staff', attributes: ['id', 'name'] },
      ],
      order: [['scanned_at', 'DESC']],
      limit: 100,
    }),
  ]);

  const perGateMap = new Map();
  for (const g of event.gates || []) {
    perGateMap.set(g.id, { gateId: g.id, gateName: g.name, gateType: g.gate_type, validCount: 0 });
  }

  const minuteBuckets = new Map();
  const conflicts = [];

  for (const l of logs) {
    if (l.result === 'valid') {
      const gateBucket = perGateMap.get(l.gate_id);
      if (gateBucket) gateBucket.validCount += 1;

      const minuteKey = new Date(l.scanned_at).toISOString().slice(0, 16);
      minuteBuckets.set(minuteKey, (minuteBuckets.get(minuteKey) || 0) + 1);
    }
    if (l.result === 'conflict') {
      conflicts.push(l);
    }
  }

  return {
    event: {
      id: event.id,
      title: event.title,
      slug: event.slug,
      qr_mode: event.qr_mode,
      allow_reentry: event.allow_reentry,
    },
    summary: {
      totalIssuedTickets: totalActiveAndCheckedIn,
      checkedInCount,
      remainingNotCheckedIn: Math.max(0, totalActiveAndCheckedIn - checkedInCount),
      wristbandRedeemedCount: wristbandCount,
      conflictsCount: conflicts.length,
    },
    perGateStats: Array.from(perGateMap.values()),
    velocityPerMinute: Array.from(minuteBuckets.entries())
      .map(([minute, count]) => ({ minute, count }))
      .slice(0, 15),
    conflicts: conflicts.slice(0, 20),
    recentLogs: logs.slice(0, 25),
  };
}
