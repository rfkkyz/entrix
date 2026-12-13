import request from 'supertest';
import { createApp } from '../src/app.js';
import { sequelize, Tenant, TenantDomain, Membership } from '../src/models/index.js';
import { runWithTenantContext, TenantIsolationError } from '../src/utils/tenantContext.js';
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

describe('Multi-Tenant Isolation Security Tests', () => {
  test('Tenant A (Konser Nusantara) tidak bisa membaca atau mengubah data Tenant B (Komunitas Kreatif) via API', async () => {
    const ownerA = await loginAs('owner.nusantara@entrix.id');
    const ownerB = await loginAs('owner.kreatif@entrix.id');

    // Ambil daftar member Tenant B menggunakan akun sah Tenant B
    const membersB = await ownerB
      .get('/api/v1/tenant/members')
      .set('X-Tenant-Slug', 'komunitas-kreatif');
    expect(membersB.status).toBe(200);
    const targetMembershipIdB = membersB.body.data[0].id;

    // 1. Owner Tenant A mencoba membaca summary Tenant B via X-Tenant-Slug
    const readSummaryB = await ownerA
      .get('/api/v1/tenant/summary')
      .set('X-Tenant-Slug', 'komunitas-kreatif');
    expect(readSummaryB.status).toBe(403);

    // 2. Owner Tenant A mencoba membaca daftar anggota Tenant B via subdomain Host header
    const readMembersViaHost = await ownerA
      .get('/api/v1/tenant/members')
      .set('Host', 'komunitas-kreatif.localhost:5000');
    expect(readMembersViaHost.status).toBe(403);

    // 3. Owner Tenant A mencoba mengubah profil Tenant B
    const patchProfileB = await ownerA
      .patch('/api/v1/tenant/profile')
      .set('X-Tenant-Slug', 'komunitas-kreatif')
      .send({ name: 'Dibajak Tenant A' });
    expect(patchProfileB.status).toBe(403);

    // 4. Owner Tenant A mengirim ID membership milik Tenant B sambil memakai konteks Tenant A -> wajib 404 (terfilter tenant_id)
    const crossIdTamper = await ownerA
      .patch(`/api/v1/tenant/members/${targetMembershipIdB}`)
      .set('X-Tenant-Slug', 'konser-nusantara')
      .send({ status: 'revoked' });
    expect(crossIdTamper.status).toBe(404);
  });

  test('Gate Staff Tenant A tidak dapat membuka scanner milik Tenant B', async () => {
    const scannerA = await loginAs('scanner.nusantara@entrix.id');

    const res = await scannerA
      .get('/api/v1/scanner/status')
      .set('X-Tenant-Slug', 'komunitas-kreatif');
    expect(res.status).toBe(403);
  });

  test('Helper Sequelize registerTenantScope menolak query tanpa tenant_id dan mencegah filter lintas-tenant', async () => {
    const tenantA = await Tenant.findOne({ where: { slug: 'konser-nusantara' } });
    const tenantB = await Tenant.findOne({ where: { slug: 'komunitas-kreatif' } });

    // Query di luar konteks tenant tanpa allowCrossTenant wajib dilempar TenantIsolationError
    await expect(TenantDomain.findAll()).rejects.toThrow(TenantIsolationError);
    await expect(Membership.findAll()).rejects.toThrow(TenantIsolationError);

    // Di dalam konteks Tenant A, query otomatis hanya mengembalikan milik Tenant A
    const domainsA = await runWithTenantContext(
      { tenantId: tenantA.id, tenantSlug: tenantA.slug, allowCrossTenant: false },
      () => TenantDomain.findAll()
    );
    expect(domainsA.length).toBeGreaterThan(0);
    expect(domainsA.every((d) => Number(d.tenant_id) === Number(tenantA.id))).toBe(true);

    // Mencoba memaksa where: { tenant_id: tenantB.id } di dalam konteks Tenant A wajib ditolak
    await expect(
      runWithTenantContext(
        { tenantId: tenantA.id, tenantSlug: tenantA.slug, allowCrossTenant: false },
        () => TenantDomain.findAll({ where: { tenant_id: tenantB.id } })
      )
    ).rejects.toThrow(TenantIsolationError);
  });
});
