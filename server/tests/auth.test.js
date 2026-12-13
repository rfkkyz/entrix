import request from 'supertest';
import { createApp } from '../src/app.js';
import { sequelize, OtpCode } from '../src/models/index.js';
import { resetTestDatabase } from './helpers/testDb.js';
import { hashToken } from '../src/utils/jwt.js';

const app = createApp();

beforeAll(async () => {
  await resetTestDatabase();
});

afterAll(async () => {
  await sequelize.close();
});

describe('Auth API (httpOnly Cookie JWT, Refresh Rotation, OTP, Self-Service EO)', () => {
  test('Login akun seed Super Admin mengembalikan cookie httpOnly dan akses /auth/me', async () => {
    const agent = request.agent(app);

    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: 'admin@entrix.id',
      password: 'Entrix123!',
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.success).toBe(true);
    expect(loginRes.body.data.user.email).toBe('admin@entrix.id');

    const cookies = loginRes.headers['set-cookie'] || [];
    expect(cookies.some((c) => c.includes('entrix_access_token') && c.includes('HttpOnly'))).toBe(
      true
    );
    expect(cookies.some((c) => c.includes('entrix_refresh_token') && c.includes('HttpOnly'))).toBe(
      true
    );

    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.memberships[0].roleCode).toBe('super_admin');
  });

  test('Registrasi pembeli baru dan refresh token rotation bekerja aman', async () => {
    const agent = request.agent(app);
    const email = `pembeli.test.${Date.now()}@entrix.id`;

    const regRes = await agent.post('/api/v1/auth/register').send({
      name: 'Pembeli Uji',
      email,
      phone: '081299988877',
      password: 'PasswordKuat123!',
    });

    expect(regRes.status).toBe(201);
    const firstCookies = regRes.headers['set-cookie'];

    // Refresh pertama berhasil dan menerbitkan token baru
    const refresh1 = await agent.post('/api/v1/auth/refresh');
    expect(refresh1.status).toBe(200);

    // Mencoba memakai ulang refresh token lama (sebelum rotasi) harus ditolak
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstCookies);
    expect(replayRes.status).toBe(401);

    // Logout mencabut sesi
    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get('/api/v1/auth/me');
    expect(meAfterLogout.status).toBe(401);
  });

  test('Registrasi Penyelenggara (EO) self-service membuat Tenant dan akses dashboard', async () => {
    const agent = request.agent(app);
    const slug = `eo-baru-${Date.now()}`;

    const res = await agent.post('/api/v1/auth/register-organizer').send({
      name: 'Pemilik EO Baru',
      email: `${slug}@entrix.id`,
      password: 'PasswordKuat123!',
      organizationName: 'EO Baru Indonesia',
      organizationSlug: slug,
      city: 'Surabaya',
    });

    expect(res.status).toBe(201);

    const summaryRes = await agent
      .get('/api/v1/tenant/summary')
      .set('X-Tenant-Slug', slug);

    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.tenant.slug).toBe(slug);
    expect(summaryRes.body.data.tenant.status).toBe('pending_kyc');
  });

  test('Alur OTP login dapat meminta dan memverifikasi kode OTP', async () => {
    const reqRes = await request(app).post('/api/v1/auth/otp/request').send({
      identifier: 'pembeli@entrix.id',
      channel: 'email',
    });
    expect(reqRes.status).toBe(200);

    // Simulasikan kode OTP yang diketahui di DB test
    await OtpCode.create({
      identifier: 'pembeli@entrix.id',
      channel: 'email',
      code_hash: hashToken('654321'),
      purpose: 'login',
      expires_at: new Date(Date.now() + 60_000),
    });

    const verifyRes = await request(app).post('/api/v1/auth/otp/verify').send({
      identifier: 'pembeli@entrix.id',
      code: '654321',
    });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.user.email).toBe('pembeli@entrix.id');
  });
});
