'use strict';

const bcrypt = require('bcryptjs');

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const passwordHash = await bcrypt.hash('Entrix123!', 10);

    const [plans] = await queryInterface.sequelize.query(
      'SELECT id, code FROM subscription_plans'
    );
    const planMap = Object.fromEntries(plans.map((p) => [p.code, p.id]));

    // 1. Seed 2 Tenant contoh
    await queryInterface.bulkInsert('tenants', [
      {
        subscription_plan_id: planMap.pro,
        name: 'Konser Nusantara',
        slug: 'konser-nusantara',
        description:
          'Promotor festival musik dan konser lintas kota terdepan di Indonesia.',
        primary_color: '#4F46E5',
        city: 'Jakarta',
        status: 'active',
        kyc_status: 'verified',
        created_at: now,
        updated_at: now,
      },
      {
        subscription_plan_id: planMap.starter,
        name: 'Komunitas Kreatif Bandung',
        slug: 'komunitas-kreatif',
        description:
          'Penyelenggara workshop desain, teknologi, dan pameran seni independen di Bandung.',
        primary_color: '#0D9488',
        city: 'Bandung',
        status: 'active',
        kyc_status: 'verified',
        created_at: now,
        updated_at: now,
      },
    ]);

    const [tenants] = await queryInterface.sequelize.query('SELECT id, slug FROM tenants');
    const tenantMap = Object.fromEntries(tenants.map((t) => [t.slug, t.id]));

    // 2. Seed Domain untuk masing-masing Tenant
    await queryInterface.bulkInsert('tenant_domains', [
      {
        tenant_id: tenantMap['konser-nusantara'],
        domain: 'konser-nusantara.localhost',
        type: 'subdomain',
        is_verified: true,
        is_primary: true,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: tenantMap['komunitas-kreatif'],
        domain: 'komunitas-kreatif.localhost',
        type: 'subdomain',
        is_verified: true,
        is_primary: true,
        created_at: now,
        updated_at: now,
      },
    ]);

    // 3. Seed Akun Pengguna (Platform, Tenant 1, Tenant 2, Pembeli)
    const userDefinitions = [
      { name: 'Super Admin ENTRIX', email: 'admin@entrix.id', phone: '08110000001', role: 'super_admin', tenantSlug: null },
      { name: 'Moderator Event', email: 'moderator@entrix.id', phone: '08110000002', role: 'moderator_event', tenantSlug: null },
      { name: 'Finance Platform', email: 'finance@entrix.id', phone: '08110000003', role: 'platform_finance', tenantSlug: null },
      { name: 'Customer Support', email: 'cs@entrix.id', phone: '08110000004', role: 'customer_support', tenantSlug: null },

      { name: 'Rama Owner Nusantara', email: 'owner.nusantara@entrix.id', phone: '08120000001', role: 'tenant_owner', tenantSlug: 'konser-nusantara' },
      { name: 'Dina Admin Nusantara', email: 'admin.nusantara@entrix.id', phone: '08120000002', role: 'tenant_admin', tenantSlug: 'konser-nusantara' },
      { name: 'Budi Finance Nusantara', email: 'finance.nusantara@entrix.id', phone: '08120000003', role: 'tenant_finance', tenantSlug: 'konser-nusantara' },
      { name: 'Sari Gate Nusantara', email: 'scanner.nusantara@entrix.id', phone: '08120000004', role: 'gate_staff', tenantSlug: 'konser-nusantara' },

      { name: 'Alya Owner Kreatif', email: 'owner.kreatif@entrix.id', phone: '08130000001', role: 'tenant_owner', tenantSlug: 'komunitas-kreatif' },
      { name: 'Tono Gate Kreatif', email: 'scanner.kreatif@entrix.id', phone: '08130000002', role: 'gate_staff', tenantSlug: 'komunitas-kreatif' },

      { name: 'Andi Pembeli', email: 'pembeli@entrix.id', phone: '08190000001', role: 'buyer', tenantSlug: null },
    ];

    await queryInterface.bulkInsert(
      'users',
      userDefinitions.map((u) => ({
        name: u.name,
        email: u.email,
        phone: u.phone,
        password_hash: passwordHash,
        email_verified_at: now,
        status: 'active',
        created_at: now,
        updated_at: now,
      }))
    );

    const [users] = await queryInterface.sequelize.query('SELECT id, email FROM users');
    const [roles] = await queryInterface.sequelize.query('SELECT id, code FROM roles');
    const userMap = Object.fromEntries(users.map((u) => [u.email, u.id]));
    const roleMap = Object.fromEntries(roles.map((r) => [r.code, r.id]));

    const memberships = userDefinitions.map((u) => ({
      user_id: userMap[u.email],
      role_id: roleMap[u.role],
      tenant_id: u.tenantSlug ? tenantMap[u.tenantSlug] : null,
      status: 'active',
      created_at: now,
      updated_at: now,
    }));

    await queryInterface.bulkInsert('memberships', memberships);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('memberships', null, {});
    await queryInterface.bulkDelete('users', null, {});
    await queryInterface.bulkDelete('tenant_domains', null, {});
    await queryInterface.bulkDelete('tenants', null, {});
  },
};
