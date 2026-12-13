import request from 'supertest';
import { createApp } from '../src/app.js';
import {
  sequelize,
  Event,
  TicketType,
  Order,
  PromoCode,
  Ticket,
  Notification,
} from '../src/models/index.js';
import { signSandboxWebhook } from '../src/services/paymentGateway/sandboxAdapter.js';
import { expireStaleOrders } from '../src/services/checkoutService.js';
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

beforeAll(async () => {
  await resetTestDatabase();
});

afterAll(async () => {
  await sequelize.close();
});

describe('Fase 3: Checkout, Lock Stok, Promo, Webhook Idempoten, E-Tiket PDF & Isolasi', () => {
  test('Quote promo ENTRIXHEMAT menghitung diskon & fee all-in dengan tepat', async () => {
    const event = await Event.findOne({
      where: { slug: 'darurat-pesta-bandung-2027' },
      allowCrossTenant: true,
    });
    const presale = await TicketType.findOne({
      where: { event_id: event.id, name: 'Festival Presale' },
      allowCrossTenant: true,
    });

    const quoteRes = await request(app)
      .post('/api/v1/checkout/quote')
      .send({
        event_slug: 'darurat-pesta-bandung-2027',
        items: [{ ticket_type_id: presale.id, quantity: 2 }],
        promo_code: 'ENTRIXHEMAT',
      });

    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.data.subtotalAmount).toBe(300000);
    expect(quoteRes.body.data.discountAmount).toBe(45000); // 15% dari 300.000
    expect(quoteRes.body.data.totalAmount).toBeGreaterThan(255000);
  });

  test('Anti-overselling: 2 checkout paralel pada sisa stok 1 hanya meloloskan 1 order', async () => {
    const ownerA = await loginAs('owner.nusantara@entrix.id');
    const evRes = await ownerA
      .post('/api/v1/tenant/events')
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({
        title: 'War Tiket Terbatas 1 Kursi',
        description: 'Uji persaingan stok paralel untuk memastikan tidak ada overselling.',
        category: 'concert',
        ticket_types: [{ name: 'VIP Tunggal', pricing_type: 'paid', price: 100000, quota: 1 }],
      });
    expect(evRes.status).toBe(201);
    const eventId = evRes.body.data.id;
    const slug = evRes.body.data.slug;
    const ticketTypeId = evRes.body.data.ticketTypes[0].id;

    await ownerA
      .post(`/api/v1/tenant/events/${eventId}/submit-review`)
      .set('X-Tenant-Slug', 'konser-nusantara');
    const mod = await loginAs('moderator@entrix.id');
    await mod
      .patch(`/api/v1/admin/events/${eventId}/moderate`)
      .send({ decision: 'approve' });

    const payload = {
      event_slug: slug,
      items: [{ ticket_type_id: ticketTypeId, quantity: 1 }],
      buyer: { name: 'War Buyer', email: 'war@entrix.id', phone: '08123456789' },
      payment_method: 'qris',
    };

    const [r1, r2] = await Promise.all([
      request(app).post('/api/v1/checkout/orders').send(payload),
      request(app).post('/api/v1/checkout/orders').send(payload),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const refreshedTicket = await TicketType.findByPk(ticketTypeId, { allowCrossTenant: true });
    expect(Number(refreshedTicket.reserved_count) + Number(refreshedTicket.sold_count)).toBe(1);
  });

  test('Guest checkout event gratis langsung terbit tiket, dan PWYW di bawah minimal ditolak', async () => {
    const workshop = await Event.findOne({
      where: { slug: 'workshop-desain-produk-digital-bandung' },
      allowCrossTenant: true,
    });
    const freeTicket = await TicketType.findOne({
      where: { event_id: workshop.id, pricing_type: 'free' },
      allowCrossTenant: true,
    });
    const pwywTicket = await TicketType.findOne({
      where: { event_id: workshop.id, pricing_type: 'pay_what_you_want' },
      allowCrossTenant: true,
    });

    // PWYW di bawah min_pwyw_price (20.000) -> 400
    const badPwyw = await request(app)
      .post('/api/v1/checkout/orders')
      .send({
        event_slug: workshop.slug,
        items: [{ ticket_type_id: pwywTicket.id, quantity: 1, custom_price: 5000 }],
        buyer: { name: 'Tamu', email: 'tamu@entrix.id', phone: '08121112223' },
      });
    expect(badPwyw.status).toBe(400);

    // Tiket gratis langsung paid & terbit tiket
    const freeRes = await request(app)
      .post('/api/v1/checkout/orders')
      .send({
        event_slug: workshop.slug,
        items: [{ ticket_type_id: freeTicket.id, quantity: 1 }],
        buyer: { name: 'Tamu Gratis', email: 'tamu.gratis@entrix.id', phone: '08121112224' },
      });
    expect(freeRes.status).toBe(201);
    expect(freeRes.body.data.order.status).toBe('paid');
    expect(freeRes.body.data.tickets.length).toBe(1);

    const notifs = await Notification.findAll({
      where: { order_id: freeRes.body.data.order.id },
    });
    expect(notifs.map((n) => n.channel).sort()).toEqual(['email', 'whatsapp']);

    // Pembeli tamu bisa cek ulang pesanan dengan nomor pesanan + email tanpa login
    const guestOrderNumber = freeRes.body.data.order.order_number;
    const guestTicketCode = freeRes.body.data.tickets[0].ticket_code;

    const wrongLookup = await request(app).post('/api/v1/checkout/lookup').send({
      order_number: guestOrderNumber,
      email: 'salah@entrix.id',
    });
    expect(wrongLookup.status).toBe(404);

    const okLookup = await request(app).post('/api/v1/checkout/lookup').send({
      order_number: guestOrderNumber,
      email: 'tamu.gratis@entrix.id',
    });
    expect(okLookup.status).toBe(200);
    const lookupToken = okLookup.body.data.guestAccessToken;

    const guestDetail = await request(app).get(
      `/api/v1/checkout/orders/${guestOrderNumber}?token=${lookupToken}`
    );
    expect(guestDetail.status).toBe(200);
    expect(guestDetail.body.data.tickets[0].ticket_code).toBe(guestTicketCode);

    const guestPdf = await request(app).get(
      `/api/v1/buyer/tickets/${guestTicketCode}/pdf?token=${lookupToken}`
    );
    expect(guestPdf.status).toBe(200);
    expect(guestPdf.headers['content-type']).toContain('application/pdf');
  });

  test('Bundling 4 orang + webhook signature + idempotency + unduh PDF + proteksi kepemilikan', async () => {
    const buyer = await loginAs('pembeli@entrix.id');
    const event = await Event.findOne({
      where: { slug: 'darurat-pesta-bandung-2027' },
      allowCrossTenant: true,
    });
    const bundleTicket = await TicketType.findOne({
      where: { event_id: event.id, bundle_size: 4 },
      allowCrossTenant: true,
    });

    const createRes = await buyer.post('/api/v1/checkout/orders').send({
      event_slug: event.slug,
      items: [{ ticket_type_id: bundleTicket.id, quantity: 1 }],
      buyer: { name: 'Andi Pembeli', email: 'pembeli@entrix.id', phone: '08190000001' },
      payment_method: 'qris',
    });
    expect(createRes.status).toBe(201);
    const orderNumber = createRes.body.data.order.order_number;

    // 1. Webhook tanpa signature valid -> 401
    const badWebhook = await request(app)
      .post('/api/v1/webhooks/payment/sandbox')
      .set('X-Webhook-Signature', 'salah')
      .send({ order_number: orderNumber, status: 'paid' });
    expect(badWebhook.status).toBe(401);

    // 2. Webhook valid pertama -> terbit 4 tiket individual
    const webhookPayload = {
      order_number: orderNumber,
      status: 'paid',
      external_reference: `SBX-PAID-${orderNumber}`,
      idempotency_key: `idem-${orderNumber}`,
    };
    const sig = signSandboxWebhook(webhookPayload);

    const okWebhook1 = await request(app)
      .post('/api/v1/webhooks/payment/sandbox')
      .set('X-Webhook-Signature', sig)
      .send(webhookPayload);
    expect(okWebhook1.status).toBe(200);
    expect(okWebhook1.body.alreadyProcessed).toBe(false);

    // 3. Webhook valid dikirim ulang (duplikat) -> idempoten, tidak terbitkan tiket ganda
    const okWebhook2 = await request(app)
      .post('/api/v1/webhooks/payment/sandbox')
      .set('X-Webhook-Signature', sig)
      .send(webhookPayload);
    expect(okWebhook2.status).toBe(200);
    expect(okWebhook2.body.alreadyProcessed).toBe(true);

    const myTicketsRes = await buyer.get('/api/v1/buyer/my-tickets');
    expect(myTicketsRes.status).toBe(200);
    const orderTickets = myTicketsRes.body.data.tickets.filter(
      (t) => t.order?.order_number === orderNumber
    );
    expect(orderTickets.length).toBe(4);
    expect(orderTickets[0].qr_secret_encrypted).toBeUndefined();

    // 4. Unduh E-Tiket PDF valid & orang lain ditolak
    const pdfRes = await buyer.get(`/api/v1/buyer/tickets/${orderTickets[0].ticket_code}/pdf`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    const otherUser = await loginAs('owner.kreatif@entrix.id');
    const forbiddenPdf = await otherUser.get(
      `/api/v1/buyer/tickets/${orderTickets[0].ticket_code}/pdf`
    );
    expect(forbiddenPdf.status).toBe(403);
  });

  test('Order kedaluwarsa otomatis mengembalikan stok reserved & kuota promo, serta isolasi tenant terjaga', async () => {
    const event = await Event.findOne({
      where: { slug: 'darurat-pesta-bandung-2027' },
      allowCrossTenant: true,
    });
    const presale = await TicketType.findOne({
      where: { event_id: event.id, name: 'Festival Presale' },
      allowCrossTenant: true,
    });
    const beforeReserved = Number(presale.reserved_count);

    const createRes = await request(app)
      .post('/api/v1/checkout/orders')
      .send({
        event_slug: event.slug,
        items: [{ ticket_type_id: presale.id, quantity: 2 }],
        promo_code: 'POTONG25K',
        buyer: { name: 'Expired Buyer', email: 'exp@entrix.id', phone: '08129990001' },
        payment_method: 'qris',
      });
    expect(createRes.status).toBe(201);
    const orderId = createRes.body.data.order.id;

    // Paksa expires_at mundur ke masa lalu lalu jalankan sweeper
    await Order.update(
      { expires_at: new Date(Date.now() - 120_000) },
      { where: { id: orderId }, allowCrossTenant: true }
    );
    await expireStaleOrders();

    const expiredOrder = await Order.findByPk(orderId, { allowCrossTenant: true });
    expect(expiredOrder.status).toBe('expired');

    const afterTicket = await TicketType.findByPk(presale.id, { allowCrossTenant: true });
    expect(Number(afterTicket.reserved_count)).toBe(beforeReserved);

    const promo = await PromoCode.findOne({
      where: { code: 'POTONG25K' },
      allowCrossTenant: true,
    });
    expect(Number(promo.used_count)).toBe(0);

    // Isolasi tenant ORM untuk model Fase 3
    await expect(Order.findAll()).rejects.toThrow(TenantIsolationError);
    await expect(PromoCode.findAll()).rejects.toThrow(TenantIsolationError);
    await expect(Ticket.findAll()).rejects.toThrow(TenantIsolationError);
  });
});
