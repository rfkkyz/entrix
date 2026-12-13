import Dexie from 'dexie';
import { verifyDynamicQrBrowser } from './totpBrowser';

export const scannerDb = new Dexie('EntrixScannerDB');

scannerDb.version(1).stores({
  tickets: 'ticket_code, event_id, ticket_type_id, order_number, holder_name, status',
  pendingScans: '++id, clientScanId, eventId, gateId, scannedAt, synced',
  meta: 'key',
});

export function getOrCreateDeviceUid() {
  let uid = localStorage.getItem('entrix_scanner_device_uid');
  if (!uid) {
    uid = `DEV-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    localStorage.setItem('entrix_scanner_device_uid', uid);
  }
  return uid;
}

export async function saveOfflineBundleToDexie(bundle) {
  await scannerDb.transaction('rw', scannerDb.tickets, scannerDb.meta, async () => {
    await scannerDb.tickets.where('event_id').equals(bundle.event.id).delete();
    if (bundle.tickets.length > 0) {
      await scannerDb.tickets.bulkPut(bundle.tickets);
    }
    await scannerDb.meta.put({
      key: `event_${bundle.event.id}`,
      event: bundle.event,
      downloadedAt: bundle.downloadedAt,
      ticketCount: bundle.tickets.length,
    });
  });
}

export async function getOfflineBundleMeta(eventId) {
  return scannerDb.meta.get(`event_${eventId}`);
}

export async function searchOfflineTicketsDexie(eventId, query) {
  const clean = String(query || '').trim().toLowerCase();
  if (clean.length < 2) return [];
  const all = await scannerDb.tickets.where('event_id').equals(Number(eventId)).toArray();
  return all
    .filter(
      (t) =>
        t.ticket_code.toLowerCase().includes(clean) ||
        t.holder_name.toLowerCase().includes(clean) ||
        t.holder_email.toLowerCase().includes(clean) ||
        (t.order_number || '').toLowerCase().includes(clean)
    )
    .slice(0, 20);
}

/**
 * Validasi scan secara offline penuh menggunakan Dexie IndexedDB + TOTP ±1 window.
 */
export async function validateAndQueueOfflineScan({
  eventId,
  gate,
  qrString = null,
  ticketCode = null,
  action = 'checkin',
  manualLookup = false,
}) {
  const raw = String(qrString || '').trim();
  let parsedCode = ticketCode ? String(ticketCode).trim().toUpperCase() : null;
  let isDynamic = false;

  if (raw.startsWith('ENTRIX-D1:')) {
    isDynamic = true;
    parsedCode = raw.split(':')[1] || null;
  } else if (raw.startsWith('ENTRIX-S1:')) {
    parsedCode = raw.split(':')[1] || null;
  } else if (raw && !parsedCode) {
    parsedCode = raw.toUpperCase();
  }

  const clientScanId = `OFF-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const scannedAt = new Date().toISOString();

  if (!parsedCode) {
    return { result: 'invalid', message: 'TIDAK VALID (Offline): Format QR tidak dikenali.' };
  }

  const ticket = await scannerDb.tickets.get(parsedCode);
  if (!ticket) {
    return {
      result: 'invalid',
      message: 'TIDAK VALID (Offline): Tiket tidak ada di database offline perangkat ini.',
    };
  }

  if (Number(ticket.event_id) !== Number(eventId)) {
    return {
      result: 'wrong_event',
      message: 'SALAH EVENT (Offline): Tiket bukan untuk event ini.',
    };
  }

  if (isDynamic) {
    const check = await verifyDynamicQrBrowser({
      qrString: raw,
      rawSecret: ticket.qr_secret,
      toleranceWindows: 1,
    });
    if (!check.valid) {
      return {
        result: 'invalid',
        message: 'TIDAK VALID (Offline): QR Dinamis kedaluwarsa atau tidak cocok.',
      };
    }
  } else if (!manualLookup && raw.startsWith('ENTRIX-S1:')) {
    const meta = await getOfflineBundleMeta(eventId);
    if (meta?.event?.qr_mode === 'dynamic_only') {
      return {
        result: 'invalid',
        message: 'TIDAK VALID (Offline): Event mewajibkan QR Dinamis.',
      };
    }
  }

  if (gate.allowed_ticket_type_ids) {
    try {
      const allowed = JSON.parse(gate.allowed_ticket_type_ids).map(Number);
      if (allowed.length > 0 && !allowed.includes(Number(ticket.ticket_type_id))) {
        return {
          result: 'wrong_gate',
          message: `SALAH GERBANG (Offline): Kategori "${ticket.ticket_type_name}" tidak diizinkan di ${gate.name}.`,
        };
      }
    } catch {
      // Abaikan
    }
  }

  if (action === 'wristband_redeem') {
    if (ticket.wristband_redeemed_at) {
      return {
        result: 'already_used',
        message: `SUDAH DITUKAR (Offline): Gelang sudah ditukar pada ${new Date(
          ticket.wristband_redeemed_at
        ).toLocaleTimeString('id-ID')}.`,
        ticket,
      };
    }
    await scannerDb.tickets.update(ticket.ticket_code, { wristband_redeemed_at: scannedAt });
  } else if (action === 'checkin') {
    if (ticket.status === 'checked_in') {
      return {
        result: 'already_used',
        message: `SUDAH DIPAKAI (Offline): Tiket ${ticket.ticket_code} sudah discan sebelumnya.`,
        ticket,
      };
    }
    await scannerDb.tickets.update(ticket.ticket_code, {
      status: 'checked_in',
      checked_in_at: scannedAt,
    });
  }

  await scannerDb.pendingScans.add({
    clientScanId,
    eventId: Number(eventId),
    gateId: Number(gate.id),
    qrString: raw || null,
    ticketCode: ticket.ticket_code,
    action,
    scannedAt,
    synced: 0,
  });

  return {
    result: 'valid',
    isOffline: true,
    message: `VALID (Mode Offline): ${ticket.holder_name} (${ticket.ticket_type_name}) — masuk antrean sinkronisasi.`,
    ticket,
  };
}

export async function listPendingScans(eventId) {
  return scannerDb.pendingScans
    .where('eventId')
    .equals(Number(eventId))
    .and((row) => row.synced === 0)
    .toArray();
}

export async function markScansSynced(clientScanIds) {
  if (!clientScanIds || clientScanIds.length === 0) return;
  await scannerDb.pendingScans
    .where('clientScanId')
    .anyOf(clientScanIds)
    .modify({ synced: 1 });
}
