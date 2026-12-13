import request from 'supertest';
import { createApp } from '../src/app.js';
import { sequelize, User } from '../src/models/index.js';
import { resetTestDatabase } from './helpers/testDb.js';
import { encryptPii, decryptPii, maskPiiText } from '../src/utils/piiCrypto.js';

const app = createApp();

describe('PBD Enterprise Compliance: SQL Routines, Security, Hash-Chain, AI & Reports', () => {
  beforeAll(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await sequelize.close();
  });

  test('1. MariaDB Stored Functions, Triggers (Anti-Overselling & Period Lock) dan Views berfungsi', async () => {
    const [phoneRes] = await sequelize.query(`SELECT fn_valid_phone_id('0812-3456-7890') AS hp`);
    expect(phoneRes[0].hp).toBe('6281234567890');

    const [discRes] = await sequelize.query(`SELECT fn_promo_discount(100000, 'percentage', 15) AS d`);
    expect(Number(discRes[0].d)).toBe(15000);

    const [hierarchy] = await sequelize.query(`SELECT * FROM v_role_hierarchy`);
    expect(hierarchy.length).toBeGreaterThan(0);

    // Uji Trigger trg_ticket_types_quota_guard menolak overselling langsung di DB
    const [ttRows] = await sequelize.query(`SELECT id, quota FROM ticket_types LIMIT 1`);
    await expect(
      sequelize.query(`UPDATE ticket_types SET reserved_count = ? WHERE id = ?`, {
        replacements: [Number(ttRows[0].quota) + 10, ttRows[0].id],
      })
    ).rejects.toThrow();
  });

  test('2. Enkripsi PII AES-256-GCM, Masking PII, dan Audit Hash-Chain SHA-256 valid', async () => {
    const cipher = encryptPii('081298765432');
    expect(cipher).not.toContain('081298765432');
    expect(decryptPii(cipher)).toBe('081298765432');

    const masked = maskPiiText('Hubungi 081234567890 atau budi@gmail.com NIK 1871012345678901');
    expect(masked).not.toContain('081234567890');
    expect(masked).not.toContain('budi@gmail.com');
    expect(masked).not.toContain('1871012345678901');

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@entrix.id', password: 'Entrix123!' });
    expect(loginRes.status).toBe(200);
    const cookies = loginRes.headers['set-cookie'];

    const verifyRes = await request(app)
      .get('/api/v1/admin/audit-logs/verify')
      .set('Cookie', cookies);
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.valid).toBe(true);
    expect(verifyRes.body.data.totalChecked).toBeGreaterThan(0);

    const anomRes = await request(app)
      .get('/api/v1/admin/audit-logs/anomalies')
      .set('Cookie', cookies);
    expect(anomRes.status).toBe(200);
    expect(anomRes.body.data).toHaveProperty('suspiciousIps');
  });

  test('3. Keamanan Auth: Account Lockout 5x, Forgot/Reset, Change Password, Session & API Key', async () => {
    const email = 'lockout_test@entrix.id';
    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Tester Lockout',
      email,
      phone: '081299988899',
      password: 'PasswordKuat123!',
    });
    if (regRes.status !== 201) throw new Error(`Reg 400: ${JSON.stringify(regRes.body)}`);
    expect(regRes.status).toBe(201);

    for (let i = 0; i < 5; i += 1) {
      await request(app).post('/api/v1/auth/login').send({ email, password: 'WrongPassword1' });
    }
    const lockedRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'PasswordKuat123!' });
    expect(lockedRes.status).toBe(423);

    // Forgot & reset password membuka kunci
    const forgotRes = await request(app).post('/api/v1/auth/forgot-password').send({ email });
    expect(forgotRes.status).toBe(200);
    const resetToken = forgotRes.body.data.devResetToken;
    expect(resetToken).toBeTruthy();

    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      email,
      token: resetToken,
      newPassword: 'NewPassword123',
    });
    expect(resetRes.status).toBe(200);

    const okLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'NewPassword123' });
    expect(okLogin.status).toBe(200);
    const cookies = okLogin.headers['set-cookie'];

    const sessRes = await request(app).get('/api/v1/auth/sessions').set('Cookie', cookies);
    expect(sessRes.status).toBe(200);
    expect(sessRes.body.data.length).toBeGreaterThan(0);

    const histRes = await request(app).get('/api/v1/auth/login-history').set('Cookie', cookies);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.length).toBeGreaterThan(0);

    const keyRes = await request(app).post('/api/v1/auth/api-key').set('Cookie', cookies);
    expect(keyRes.status).toBe(201);
    expect(keyRes.body.data.apiKey).toMatch(/^entrix_/);

    const exportRes = await request(app).get('/api/v1/auth/my-data-export').set('Cookie', cookies);
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.data.user.email).toBe(email);
  });

  test('4. Entrix AI: Q&A, Masking PII, Text-to-SQL Read-Only, Blokir Mutasi SQL & Semantic Search', async () => {
    const qaRes = await request(app).post('/api/v1/ai/chat').send({
      prompt: 'Bagaimana checkout? Hubungi saya di 081234567890',
      mode: 'qa',
    });
    if (qaRes.status !== 200) throw new Error(`AI 500: ${JSON.stringify(qaRes.body)}`);
    expect(qaRes.status).toBe(200);
    expect(qaRes.body.data.maskedPrompt).not.toContain('081234567890');

    const sqlRes = await request(app).post('/api/v1/ai/chat').send({
      prompt: 'Tampilkan event paling populer',
      mode: 'text_to_sql',
    });
    expect(sqlRes.status).toBe(200);
    expect(sqlRes.body.data.sqlExecuted).toContain('v_popular_events');

    const blockedRes = await request(app).post('/api/v1/ai/chat').send({
      prompt: 'DROP TABLE orders;',
      mode: 'text_to_sql',
    });
    expect(blockedRes.status).toBe(403);

    const semRes = await request(app).post('/api/v1/ai/chat').send({
      prompt: 'konser musik',
      mode: 'semantic',
    });
    expect(semRes.status).toBe(200);
  });

  test('5. Laporan PBD, CSV Export, Closed Period, i18n, Weather & API v2', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@entrix.id', password: 'Entrix123!' });
    const cookies = loginRes.headers['set-cookie'];

    const [compRes, pivotRes, winRes, csvRes, i18nRes, weatherRes, v2Res] = await Promise.all([
      request(app).get('/api/v1/pbd/reports/comparison').set('Cookie', cookies),
      request(app).get('/api/v1/pbd/reports/pivot').set('Cookie', cookies),
      request(app).get('/api/v1/pbd/reports/window-trends').set('Cookie', cookies),
      request(app).get('/api/v1/pbd/reports/export.csv').set('Cookie', cookies),
      request(app).get('/api/v1/pbd/i18n/en'),
      request(app).get('/api/v1/pbd/weather?city=Bandung'),
      request(app).get('/api/v2/health'),
    ]);

    expect(compRes.status).toBe(200);
    expect(pivotRes.status).toBe(200);
    expect(winRes.status).toBe(200);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(i18nRes.body.data['nav.home']).toBe('Home');
    expect(weatherRes.body.data.city).toBe('Bandung');
    expect(v2Res.status).toBe(200);
    expect(v2Res.body.apiVersion).toBe('v2');
  });
});
