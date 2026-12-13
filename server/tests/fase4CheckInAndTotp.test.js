import request from 'supertest';
import { createApp } from '../src/app.js';
import {
  sequelize,
  Event,
  EventSession,
  TicketType,
  CheckInGate,
  CheckInLog,
} from '../src/models/index.js';
import { signSandboxWebhook } from '../src/services/paymentGateway/sandboxAdapter.js';
import { buildDynamicQrPayload } from '../src/utils/totpQr.js';
import { TenantIsolationError } from '../src/utils/tenantContext.js';
import { resetTestDatabase } from './helpers/testDb.js';

const app = createApp();

async function loginAs(email) {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({
    email,
    password: 'Entrix123!',
  });
  expect(res.status).toBe(200);
  return agent;
}

async function buyAndPayTicket(buyerAgent, eventSlug, ticketTypeId) {
  const createRes = await buyerAgent.post('/api/v1/checkout/orders').send({
    event_slug: eventSlug,
    items: [{ ticket_type_id: ticketTypeId, quantity: 1 }],
    buyer: { name: 'Andi Pembeli', email: 'pembeli@entrix.id', phone: '08190000001' },
    payment_method: 'qris',
  });
  expect(createRes.status).toBe(201);
  const orderNumber = createRes.body.data.order.order_number;

  const payload = {
    order_number: orderNumber,
    status: 'paid',
    idempotency_key: `f4-${orderNumber}`,
  };
  const sig = signSandboxWebhook(payload);
  const wh = await request(app)
    .post('/api/v1/webhooks/payment/sandbox')
    .set('X-Webhook-Signature', sig)
    .send(payload);
  expect(wh.status).toBe(200);

  const detail = await buyerAgent.get(`/api/v1/checkout/orders/${orderNumber}`);
  return detail.body.data.tickets[0];
}

beforeAll(async () => {
  await resetTestDatabase();
});

afterAll(async () => {
  await sequelize.close();
});

describe('Fase 4: QR Dinamis TOTP, Undangan Staff, Check-in Validasi, Offline Conflict & Live Stats', () => {
  test('QR Dinamis TOTP berotasi 30s (±1 window valid, expired ditolak) dan hanya untuk pemilik tiket', async () => {
    const buyer = await loginAs('pembeli@entrix.id');
    const event = await Event.findOne({
      where: { slug: 'darurat-pesta-bandung-2027' },
      allowCrossTenant: true,
    });
    const presale = await TicketType.findOne({
      where: { event_id: event.id, name: 'Festival Presale' },
      allowCrossTenant: true,
    });

    const ticket = await buyAndPayTicket(buyer, event.slug, presale.id);

    // Orang lain ditolak melihat secret TOTP
    const otherUser = await loginAs('owner.kreatif@entrix.id');
    const forbiddenQr = await otherUser.get(
      `/api/v1/buyer/tickets/${ticket.ticket_code}/dynamic-qr`
    );
    expect(forbiddenQr.status).toBe(403);

    const qrRes = await buyer.get(`/api/v1/buyer/tickets/${ticket.ticket_code}/dynamic-qr`);
    expect(qrRes.status).toBe(200);
    const { totpSecret, qrString } = qrRes.body.data;
    expect(qrString).toMatch(/^ENTRIX-D1:/);

    // Buat QR kadaluwarsa 90 detik lalu (3 window di belakang -> di luar toleransi ±1)
    const expiredQr = buildDynamicQrPayload({
      ticketCode: ticket.ticket_code,
      rawSecret: totpSecret,
      timestampMs: Date.now() - 95 * 1000,
    }).qrString;

    const scanner = await loginAs('scanner.nusantara@entrix.id');
    const mainGate = await CheckInGate.findOne({
      where: { event_id: event.id, name: 'Gerbang Utama Festival' },
      allowCrossTenant: true,
    });

    const expiredScan = await scanner
      .post('/api/v1/scanner/scan')
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({ event_id: event.id, gate_id: mainGate.id, qr_string: expiredQr });
    expect(expiredScan.status).toBe(200);
    expect(expiredScan.body.data.result).toBe('invalid');

    // QR saat ini valid -> status berubah checked_in; scan kedua -> already_used
    const validScan = await scanner
      .post('/api/v1/scanner/scan')
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({ event_id: event.id, gate_id: mainGate.id, qr_string: qrString });
    expect(validScan.body.data.result).toBe('valid');

    const dupScan = await scanner
      .post('/api/v1/scanner/scan')
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({ event_id: event.id, gate_id: mainGate.id, qr_string: qrString });
    expect(dupScan.body.data.result).toBe('already_used');
    expect(dupScan.body.data.firstScanInfo.gateName).toBe('Gerbang Utama Festival');
  });

  test('Undangan link Gate Staff tanpa daftar penuh, wrong_gate, wrong_event, wrong_day, redeem gelang & re-entry', async () => {
    const ownerA = await loginAs('owner.nusantara@entrix.id');
    const darurat = await Event.findOne({
      where: { slug: 'darurat-pesta-bandung-2027' },
      allowCrossTenant: true,
    });
    const festival = await Event.findOne({
      where: { slug: 'nusantara-sound-festival-2027' },
      allowCrossTenant: true,
    });

    // 1. EO buat link undangan Gate Staff
    const inviteRes = await ownerA
      .post(`/api/v1/tenant/events/${darurat.id}/gate-invites`)
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({ staff_name: 'Petugas Undangan Baru' });
    expect(inviteRes.status).toBe(201);
    const { inviteToken } = inviteRes.body.data;

    // Staff baru klaim undangan -> otomatis dapat cookie session gate_staff
    const guestStaffAgent = request.agent(app);
    const acceptRes = await guestStaffAgent.post('/api/v1/scanner/invite/accept').send({
      token: inviteToken,
      staff_name: 'Bima Gate Undangan',
    });
    expect(acceptRes.status).toBe(200);

    // Staff undangan tidak boleh akses dashboard keuangan EO
    const denyDash = await guestStaffAgent
      .get('/api/v1/tenant/summary')
      .set('X-Tenant-Slug', 'konser-nusantara');
    expect(denyDash.status).toBe(403);

    // Staff bisa membuka daftar event scanner
    const evList = await guestStaffAgent
      .get('/api/v1/scanner/events')
      .set('X-Tenant-Slug', 'konser-nusantara');
    expect(evList.status).toBe(200);

    // 2. Beli tiket Festival Presale Darurat Pesta
    const buyer = await loginAs('pembeli@entrix.id');
    const presale = await TicketType.findOne({
      where: { event_id: darurat.id, name: 'Festival Presale' },
      allowCrossTenant: true,
    });
    const ticket = await buyAndPayTicket(buyer, darurat.slug, presale.id);

    const gates = await CheckInGate.findAll({
      where: { event_id: darurat.id },
      allowCrossTenant: true,
    });
    const mainGate = gates.find((g) => g.name === 'Gerbang Utama Festival');
    const vipGate = gates.find((g) => g.name === 'Pintu VIP Lounge');
    const wristbandGate = gates.find((g) => g.name === 'Booth Penukaran Gelang');
    const festivalGate = await CheckInGate.findOne({
      where: { event_id: festival.id },
      allowCrossTenant: true,
    });

    // Wrong gate: Presale masuk ke Pintu VIP -> wrong_gate
    const wrongGateRes = await guestStaffAgent
      .post('/api/v1/scanner/scan')
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({ event_id: darurat.id, gate_id: vipGate.id, ticket_code: ticket.ticket_code, manual_lookup: true });
    expect(wrongGateRes.body.data.result).toBe('wrong_gate');

    // Wrong event: Tiket Darurat Pesta discan di event Nusantara Sound Festival -> wrong_event
    const wrongEvRes = await ownerA
      .post('/api/v1/scanner/scan')
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({ event_id: festival.id, gate_id: festivalGate.id, ticket_code: ticket.ticket_code, manual_lookup: true });
    expect(wrongEvRes.body.data.result).toBe('wrong_event');

    // Wrong day: Tiket Day 1 Pass discan saat memilih sesi Hari 2 -> wrong_day
    const day1Type = await TicketType.findOne({
      where: { event_id: festival.id, name: 'Day 1 Pass (Early Bird)' },
      allowCrossTenant: true,
    });
    const day2Session = await EventSession.findOne({
      where: { event_id: festival.id, sort_order: 2 },
      allowCrossTenant: true,
    });
    const day1Ticket = await buyAndPayTicket(buyer, festival.slug, day1Type.id);
    const wrongDayRes = await ownerA
      .post('/api/v1/scanner/scan')
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({
        event_id: festival.id,
        gate_id: festivalGate.id,
        active_session_id: day2Session.id,
        ticket_code: day1Ticket.ticket_code,
        manual_lookup: true,
      });
    expect(wrongDayRes.body.data.result).toBe('wrong_day');

    // Wristband redeem -> valid, ulang -> already_used
    const redeem1 = await guestStaffAgent
      .post('/api/v1/scanner/scan')
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({
        event_id: darurat.id,
        gate_id: wristbandGate.id,
        action: 'wristband_redeem',
        ticket_code: ticket.ticket_code,
        manual_lookup: true,
      });
    expect(redeem1.body.data.result).toBe('valid');

    const redeem2 = await guestStaffAgent
      .post('/api/v1/scanner/scan')
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({
        event_id: darurat.id,
        gate_id: wristbandGate.id,
        action: 'wristband_redeem',
        ticket_code: ticket.ticket_code,
        manual_lookup: true,
      });
    expect(redeem2.body.data.result).toBe('already_used');

    // Check-in masuk -> re-entry keluar -> re-entry masuk kembali
    await guestStaffAgent
      .post('/api/v1/scanner/scan')
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({ event_id: darurat.id, gate_id: mainGate.id, ticket_code: ticket.ticket_code, manual_lookup: true });

    const outRes = await guestStaffAgent
      .post('/api/v1/scanner/scan')
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({
        event_id: darurat.id,
        gate_id: mainGate.id,
        action: 'reentry_out',
        ticket_code: ticket.ticket_code,
        manual_lookup: true,
      });
    expect(outRes.body.data.result).toBe('valid');

    const inRes = await guestStaffAgent
      .post('/api/v1/scanner/scan')
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({
        event_id: darurat.id,
        gate_id: mainGate.id,
        action: 'reentry_in',
        ticket_code: ticket.ticket_code,
        manual_lookup: true,
      });
    expect(inRes.body.data.result).toBe('valid');
  });

  test('Mode Offline Sync mendeteksi konflik multi-perangkat, live check-in stats akurat, dan isolasi tenant terjaga', async () => {
    const buyer = await loginAs('pembeli@entrix.id');
    const scanner = await loginAs('scanner.nusantara@entrix.id');
    const ownerA = await loginAs('owner.nusantara@entrix.id');
    const ownerB = await loginAs('owner.kreatif@entrix.id');

    const darurat = await Event.findOne({
      where: { slug: 'darurat-pesta-bandung-2027' },
      allowCrossTenant: true,
    });
    const presale = await TicketType.findOne({
      where: { event_id: darurat.id, name: 'Festival Presale' },
      allowCrossTenant: true,
    });
    const mainGate = await CheckInGate.findOne({
      where: { event_id: darurat.id, name: 'Gerbang Utama Festival' },
      allowCrossTenant: true,
    });

    const ticket = await buyAndPayTicket(buyer, darurat.slug, presale.id);

    // 1. Unduh offline bundle
    const bundleRes = await scanner
      .get(`/api/v1/scanner/events/${darurat.id}/offline-bundle`)
      .set('X-Tenant-Slug', 'konser-nusantara');
    expect(bundleRes.status).toBe(200);
    const bundledTicket = bundleRes.body.data.tickets.find(
      (t) => t.ticket_code === ticket.ticket_code
    );
    expect(bundledTicket.qr_secret).toBeTruthy();

    // 2. Perangkat 1 dan Perangkat 2 sama-sama men-scan tiket yang sama saat offline
    const sync1 = await scanner
      .post('/api/v1/scanner/sync')
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({
        event_id: darurat.id,
        gate_id: mainGate.id,
        device_uid: 'DEVICE-01',
        scans: [
          {
            clientScanId: `DEV1-${ticket.ticket_code}`,
            ticketCode: ticket.ticket_code,
            action: 'checkin',
            scannedAt: new Date(Date.now() - 20_000).toISOString(),
          },
        ],
      });
    expect(sync1.status).toBe(200);
    expect(sync1.body.data.conflictsCount).toBe(0);

    const sync2 = await scanner
      .post('/api/v1/scanner/sync')
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({
        event_id: darurat.id,
        gate_id: mainGate.id,
        device_uid: 'DEVICE-02',
        scans: [
          {
            clientScanId: `DEV2-${ticket.ticket_code}`,
            ticketCode: ticket.ticket_code,
            action: 'checkin',
            scannedAt: new Date(Date.now() - 10_000).toISOString(),
          },
        ],
      });
    expect(sync2.status).toBe(200);
    expect(sync2.body.data.conflictsCount).toBe(1);
    expect(sync2.body.data.conflicts[0].result).toBe('conflict');

    // 3. Dashboard Check-in Live menampilkan konflik & statistik ter-update
    const liveRes = await ownerA
      .get(`/api/v1/tenant/events/${darurat.id}/checkin-live`)
      .set('X-Tenant-Slug', 'konser-nusantara');
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.data.summary.checkedInCount).toBeGreaterThanOrEqual(2);
    expect(liveRes.body.data.summary.conflictsCount).toBeGreaterThanOrEqual(1);

    // 4. Isolasi Tenant: Owner Tenant B tidak dapat melihat gerbang/statistik Tenant A
    const tamperLive = await ownerB
      .get(`/api/v1/tenant/events/${darurat.id}/checkin-live`)
      .set('X-Tenant-Slug', 'komunitas-kreatif');
    expect(tamperLive.status).toBe(404);

    await expect(CheckInGate.findAll()).rejects.toThrow(TenantIsolationError);
    await expect(CheckInLog.findAll()).rejects.toThrow(TenantIsolationError);
  });
});
