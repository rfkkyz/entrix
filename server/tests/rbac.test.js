import request from 'supertest';
import { createApp } from '../src/app.js';
import { sequelize } from '../src/models/index.js';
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

describe('RBAC Permission Enforcement', () => {
  test('Super Admin dapat mengakses semua endpoint admin dan membuat role platform baru', async () => {
    const admin = await loginAs('admin@entrix.id');

    const summary = await admin.get('/api/v1/admin/summary');
    expect(summary.status).toBe(200);

    const roleRes = await admin.post('/api/v1/admin/roles').send({
      code: `auditor_${Date.now()}`,
      name: 'Auditor Platform',
      description: 'Hanya membaca log audit',
      permissionCodes: ['platform.dashboard.read', 'platform.audit.read'],
    });
    expect(roleRes.status).toBe(201);

    const logs = await admin.get('/api/v1/admin/audit-logs');
    expect(logs.status).toBe(200);
  });

  test('Moderator Event hanya boleh akses permission miliknya, ditolak untuk kelola tenant & audit log', async () => {
    const mod = await loginAs('moderator@entrix.id');

    expect((await mod.get('/api/v1/admin/summary')).status).toBe(200);
    expect((await mod.get('/api/v1/admin/tenants')).status).toBe(200);

    // Tidak punya platform.tenant.manage
    const suspendRes = await mod.patch('/api/v1/admin/tenants/1').send({ status: 'suspended' });
    expect(suspendRes.status).toBe(403);

    // Tidak punya platform.audit.read
    expect((await mod.get('/api/v1/admin/audit-logs')).status).toBe(403);
  });

  test('Pembeli tidak dapat masuk panel admin, dashboard tenant, maupun scanner', async () => {
    const buyer = await loginAs('pembeli@entrix.id');

    expect((await buyer.get('/api/v1/admin/summary')).status).toBe(403);
    expect(
      (await buyer.get('/api/v1/tenant/summary').set('X-Tenant-Slug', 'konser-nusantara')).status
    ).toBe(403);
    expect(
      (await buyer.get('/api/v1/scanner/status').set('X-Tenant-Slug', 'konser-nusantara')).status
    ).toBe(403);
  });

  test('Gate Staff hanya boleh membuka scanner, tidak boleh melihat dashboard atau tim EO', async () => {
    const scanner = await loginAs('scanner.nusantara@entrix.id');

    const scannerRes = await scanner
      .get('/api/v1/scanner/status')
      .set('X-Tenant-Slug', 'konser-nusantara');
    expect(scannerRes.status).toBe(200);
    expect(scannerRes.body.data.scannerReady).toBe(true);

    const tenantDash = await scanner
      .get('/api/v1/tenant/summary')
      .set('X-Tenant-Slug', 'konser-nusantara');
    expect(tenantDash.status).toBe(403);

    const tenantMembers = await scanner
      .get('/api/v1/tenant/members')
      .set('X-Tenant-Slug', 'konser-nusantara');
    expect(tenantMembers.status).toBe(403);
  });

  test('Tenant Finance dapat melihat ringkasan EO tetapi ditolak mengubah tim atau profil', async () => {
    const finance = await loginAs('finance.nusantara@entrix.id');

    expect(
      (await finance.get('/api/v1/tenant/summary').set('X-Tenant-Slug', 'konser-nusantara')).status
    ).toBe(200);

    expect(
      (
        await finance
          .post('/api/v1/tenant/members')
          .set('X-Tenant-Slug', 'konser-nusantara')
          .send({ email: 'baru@entrix.id', roleCode: 'gate_staff' })
      ).status
    ).toBe(403);

    expect(
      (
        await finance
          .patch('/api/v1/tenant/profile')
          .set('X-Tenant-Slug', 'konser-nusantara')
          .send({ name: 'Ubah Paksa' })
      ).status
    ).toBe(403);
  });
});
