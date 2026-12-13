import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { sequelize, Event, Tenant } from '../src/models/index.js';
import { UPLOADS_ROOT } from '../src/services/storageService.js';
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

describe('Fase 2: KYC, Event CRUD, Moderasi, Katalog All-In, Isolasi & SEO', () => {
  test('Aturan KYC: event berbayar ditolak sebelum KYC, event gratis boleh dengan batas kuota, lalu KYC diverifikasi Finance', async () => {
    const eoAgent = request.agent(app);
    const slug = `eo-kyc-${Date.now()}`;

    const regRes = await eoAgent.post('/api/v1/auth/register-organizer').send({
      name: 'EO Belum KYC',
      email: `${slug}@entrix.id`,
      password: 'PasswordKuat123!',
      organizationName: 'Komunitas Baru Test',
      organizationSlug: slug,
      city: 'Yogyakarta',
    });
    expect(regRes.status).toBe(201);

    // 1. Buat event berbayar sebelum KYC -> wajib gagal saat submit-review
    const paidEvRes = await eoAgent
      .post('/api/v1/tenant/events')
      .set('X-Tenant-Slug', slug)
      .send({
        title: 'Konser Berbayar Belum KYC',
        description: 'Deskripsi lengkap konser berbayar sebelum KYC diverifikasi.',
        category: 'concert',
        ticket_types: [{ name: 'Reguler', pricing_type: 'paid', price: 100000, quota: 100 }],
      });
    expect(paidEvRes.status).toBe(201);
    const paidEventId = paidEvRes.body.data.id;

    const submitPaidFail = await eoAgent
      .post(`/api/v1/tenant/events/${paidEventId}/submit-review`)
      .set('X-Tenant-Slug', slug);
    expect(submitPaidFail.status).toBe(403);

    // 2. Buat event gratis dengan kuota melebihi batas (250 > 200) -> ditolak 400
    const freeEvRes = await eoAgent
      .post('/api/v1/tenant/events')
      .set('X-Tenant-Slug', slug)
      .send({
        title: 'Meetup Gratis Komunitas',
        description: 'Acara meetup komunitas gratis sebelum verifikasi KYC.',
        category: 'seminar',
        event_format: 'online',
        ticket_types: [{ name: 'Tiket Gratis', pricing_type: 'free', price: 0, quota: 250 }],
      });
    expect(freeEvRes.status).toBe(201);
    const freeEventId = freeEvRes.body.data.id;
    const freeTicketId = freeEvRes.body.data.ticketTypes[0].id;

    const submitFreeOverQuota = await eoAgent
      .post(`/api/v1/tenant/events/${freeEventId}/submit-review`)
      .set('X-Tenant-Slug', slug);
    expect(submitFreeOverQuota.status).toBe(400);

    // Kurangi kuota ke 150 (<= 200) -> berhasil diajukan ke moderasi!
    await eoAgent
      .patch(`/api/v1/tenant/events/${freeEventId}/tickets/${freeTicketId}`)
      .set('X-Tenant-Slug', slug)
      .send({ quota: 150 });

    const submitFreeOk = await eoAgent
      .post(`/api/v1/tenant/events/${freeEventId}/submit-review`)
      .set('X-Tenant-Slug', slug);
    expect(submitFreeOk.status).toBe(200);
    expect(submitFreeOk.body.data.status).toBe('pending_review');

    // 3. Submit dokumen KYC + verifikasi oleh tim Finance Platform
    const dummyPng = await sharp({
      create: { width: 400, height: 250, channels: 3, background: { r: 79, g: 70, b: 229 } },
    })
      .png()
      .toBuffer();

    const kycRes = await eoAgent
      .post('/api/v1/tenant/kyc')
      .set('X-Tenant-Slug', slug)
      .field('legal_type', 'individual')
      .field('owner_name', 'EO Belum KYC')
      .field('id_number', '3273010203040009')
      .attach('id_card', dummyPng, 'ktp.png');

    expect(kycRes.status).toBe(201);
    expect(kycRes.body.data.id_number_masked).toBe('3273********0009');

    const financeAgent = await loginAs('finance@entrix.id');
    const reviewRes = await financeAgent
      .patch(`/api/v1/admin/kyc/${kycRes.body.data.id}/review`)
      .send({ decision: 'verified' });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.data.status).toBe('verified');

    // 4. Sekarang event berbayar bisa diajukan & disetujui Moderator
    const submitPaidOk = await eoAgent
      .post(`/api/v1/tenant/events/${paidEventId}/submit-review`)
      .set('X-Tenant-Slug', slug);
    expect(submitPaidOk.status).toBe(200);

    const modAgent = await loginAs('moderator@entrix.id');
    const approveRes = await modAgent
      .patch(`/api/v1/admin/events/${paidEventId}/moderate`)
      .send({ decision: 'approve', is_featured: true });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('published');
  });

  test('Upload poster event otomatis menghasilkan gambar Open Graph 1200x630 px', async () => {
    const ownerA = await loginAs('owner.nusantara@entrix.id');
    const eventsRes = await ownerA
      .get('/api/v1/tenant/events')
      .set('X-Tenant-Slug', 'konser-nusantara');
    expect(eventsRes.status).toBe(200);
    const targetEventId = eventsRes.body.data[0].id;

    const squareImg = await sharp({
      create: { width: 900, height: 900, channels: 3, background: { r: 20, g: 184, b: 166 } },
    })
      .png()
      .toBuffer();

    const uploadRes = await ownerA
      .post(`/api/v1/tenant/events/${targetEventId}/poster`)
      .set('X-Tenant-Slug', 'konser-nusantara')
      .attach('poster', squareImg, 'poster.png');

    expect(uploadRes.status).toBe(200);
    const ogUrl = uploadRes.body.data.og_image_url;
    expect(ogUrl).toMatch(/^\/uploads\/posters-og\//);

    const localOgPath = path.join(UPLOADS_ROOT, ogUrl.replace('/uploads/', ''));
    const ogBuffer = await fs.readFile(localOgPath);
    const meta = await sharp(ogBuffer).metadata();
    expect(meta.width).toBe(1200);
    expect(meta.height).toBe(630);
  });

  test('Katalog publik menyembunyikan streaming_url, menampilkan harga all-in, dan isolasi tenant pada Event terjaga', async () => {
    // 1. Cek katalog publik & detail event
    const listRes = await request(app).get('/api/v1/public/events?city=Bandung');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items.length).toBeGreaterThanOrEqual(2);

    const detailRes = await request(app).get('/api/v1/public/events/darurat-pesta-bandung-2027');
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.streaming_url).toBeUndefined();
    expect(detailRes.body.data.starting_price_all_in).toBeGreaterThan(150000); // termasuk fee platform transparan

    // 2. Isolasi tenant: Owner Konser Nusantara mencoba akses/edit event milik Komunitas Kreatif -> wajib 404
    const ownerA = await loginAs('owner.nusantara@entrix.id');
    const kreatifEvent = await Event.findOne({
      where: { slug: 'workshop-desain-produk-digital-bandung' },
      allowCrossTenant: true,
    });

    const tamperGet = await ownerA
      .get(`/api/v1/tenant/events/${kreatifEvent.id}`)
      .set('X-Tenant-Slug', 'konser-nusantara');
    expect(tamperGet.status).toBe(404);

    // Query langsung Event.findAll() tanpa tenant context wajib melempar TenantIsolationError
    await expect(Event.findAll()).rejects.toThrow(TenantIsolationError);
  });

  test('SEO SSR Meta Tag, JSON-LD Event, sitemap.xml, robots.txt, dan noindex bekerja benar', async () => {
    // 1. Halaman detail event
    const eventHtmlRes = await request(app).get('/event/darurat-pesta-bandung-2027');
    expect(eventHtmlRes.status).toBe(200);
    expect(eventHtmlRes.text).toContain('<title>Darurat Pesta Bandung 2027 | ENTRIX</title>');
    expect(eventHtmlRes.text).toContain('property="og:title"');
    expect(eventHtmlRes.text).toContain('property="og:image:width" content="1200"');
    expect(eventHtmlRes.text).toContain('name="twitter:card" content="summary_large_image"');
    expect(eventHtmlRes.text).toContain('application/ld+json');
    expect(eventHtmlRes.text).toContain('"@type":"Event"');
    expect(eventHtmlRes.text).toContain('"priceCurrency":"IDR"');

    // 2. Halaman etalase tenant
    const tenantHtmlRes = await request(app).get('/o/konser-nusantara');
    expect(tenantHtmlRes.status).toBe(200);
    expect(tenantHtmlRes.text).toContain('Konser Nusantara');
    expect(tenantHtmlRes.text).toContain('property="og:title"');

    // 3. Halaman privat wajib noindex
    const adminHtmlRes = await request(app).get('/admin');
    expect(adminHtmlRes.status).toBe(200);
    expect(adminHtmlRes.text).toContain('content="noindex, nofollow"');

    const tenantDashHtml = await request(app).get('/tenant/events');
    expect(tenantDashHtml.text).toContain('content="noindex, nofollow"');

    // 4. sitemap.xml & robots.txt
    const sitemapRes = await request(app).get('/sitemap.xml');
    expect(sitemapRes.status).toBe(200);
    expect(sitemapRes.text).toContain('/event/darurat-pesta-bandung-2027');
    expect(sitemapRes.text).toContain('/o/konser-nusantara');

    const robotsRes = await request(app).get('/robots.txt');
    expect(robotsRes.status).toBe(200);
    expect(robotsRes.text).toContain('Disallow: /admin');
    expect(robotsRes.text).toContain('Disallow: /checkout');
    expect(robotsRes.text).toContain('Sitemap:');
  });
});
