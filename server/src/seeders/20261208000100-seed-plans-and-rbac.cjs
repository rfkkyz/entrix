'use strict';

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    // 1. Seed Paket Langganan
    await queryInterface.bulkInsert('subscription_plans', [
      {
        code: 'starter',
        name: 'Starter Gratis',
        monthly_price: 0,
        platform_fee_percent: 3.5,
        platform_fee_fixed: 2500,
        max_active_events: 5,
        allow_custom_domain: false,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        code: 'pro',
        name: 'Pro Organizer',
        monthly_price: 299000,
        platform_fee_percent: 2.5,
        platform_fee_fixed: 1500,
        max_active_events: 50,
        allow_custom_domain: true,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ]);

    // 2. Seed Permissions berbasis modul
    const permissionRows = [
      { code: 'platform.dashboard.read', module: 'platform', description: 'Melihat ringkasan panel Super Admin' },
      { code: 'platform.tenant.read', module: 'platform', description: 'Melihat daftar tenant' },
      { code: 'platform.tenant.manage', module: 'platform', description: 'Mengaktifkan, menangguhkan, atau mengubah paket tenant' },
      { code: 'platform.event.moderate', module: 'platform', description: 'Review dan moderasi event sebelum tayang' },
      { code: 'platform.finance.manage', module: 'platform', description: 'Mengelola pengaturan keuangan dan fee platform' },
      { code: 'platform.kyc.verify', module: 'platform', description: 'Verifikasi dokumen KYC penyelenggara' },
      { code: 'platform.payout.process', module: 'platform', description: 'Menyetujui dan memproses payout tenant' },
      { code: 'platform.refund.process', module: 'platform', description: 'Memproses antrean refund platform' },
      { code: 'platform.support.manage', module: 'platform', description: 'Menangani tiket bantuan pengguna' },
      { code: 'platform.marketing.manage', module: 'platform', description: 'Mengelola banner beranda dan promo platform' },
      { code: 'platform.role.manage', module: 'platform', description: 'Mengelola staf dan role platform' },
      { code: 'platform.audit.read', module: 'platform', description: 'Membaca audit log sistem' },

      { code: 'tenant.dashboard.read', module: 'tenant', description: 'Melihat ringkasan dashboard tenant' },
      { code: 'tenant.settings.manage', module: 'tenant', description: 'Mengubah profil dan etalase tenant' },
      { code: 'tenant.team.read', module: 'tenant', description: 'Melihat daftar anggota tim dan role tenant' },
      { code: 'tenant.team.manage', module: 'tenant', description: 'Mengundang dan mengatur role tim tenant' },
      { code: 'tenant.event.manage', module: 'tenant', description: 'Membuat dan mengubah event tenant' },
      { code: 'tenant.ticket.manage', module: 'tenant', description: 'Mengelola kategori tiket dan kuota' },
      { code: 'tenant.promo.manage', module: 'tenant', description: 'Mengelola kode promo tenant' },
      { code: 'tenant.finance.read', module: 'tenant', description: 'Melihat saldo dan transaksi keuangan tenant' },
      { code: 'tenant.payout.request', module: 'tenant', description: 'Mengajukan pencairan dana payout' },
      { code: 'tenant.report.read', module: 'tenant', description: 'Melihat dan ekspor laporan penjualan' },

      { code: 'scanner.access', module: 'scanner', description: 'Membuka aplikasi scanner check-in' },
      { code: 'scanner.checkin', module: 'scanner', description: 'Melakukan scan dan validasi tiket di gerbang' },

      { code: 'buyer.ticket.read', module: 'buyer', description: 'Melihat halaman Tiket Saya dan riwayat pesanan' },
      { code: 'buyer.order.create', module: 'buyer', description: 'Melakukan pembelian tiket' },
    ].map((p) => ({ ...p, created_at: now, updated_at: now }));

    await queryInterface.bulkInsert('permissions', permissionRows);

    // 3. Seed Roles
    const roleRows = [
      { code: 'super_admin', name: 'Super Admin', scope: 'platform', description: 'Pemilik platform dengan akses penuh', is_system: true },
      { code: 'moderator_event', name: 'Moderator Event', scope: 'platform', description: 'Review dan persetujuan event', is_system: true },
      { code: 'platform_finance', name: 'Finance Platform', scope: 'platform', description: 'Verifikasi KYC, payout, dan refund', is_system: true },
      { code: 'customer_support', name: 'Customer Support', scope: 'platform', description: 'Helpdesk dan dukungan pembeli', is_system: true },
      { code: 'marketing', name: 'Marketing Platform', scope: 'platform', description: 'Banner, event unggulan, dan voucher', is_system: true },
      { code: 'tenant_owner', name: 'Tenant Owner', scope: 'tenant', description: 'Pemilik organisasi penyelenggara event', is_system: true },
      { code: 'tenant_admin', name: 'Tenant Admin', scope: 'tenant', description: 'Pengelola event, tiket, dan promo EO', is_system: true },
      { code: 'tenant_finance', name: 'Tenant Finance', scope: 'tenant', description: 'Keuangan, laporan, dan payout EO', is_system: true },
      { code: 'gate_staff', name: 'Gate Staff / Scanner', scope: 'tenant', description: 'Petugas scan tiket di pintu masuk', is_system: true },
      { code: 'buyer', name: 'Pembeli / Pengunjung', scope: 'buyer', description: 'Pembeli tiket event', is_system: true },
    ].map((r) => ({ ...r, created_at: now, updated_at: now }));

    await queryInterface.bulkInsert('roles', roleRows);

    // 4. Petakan Role -> Permission
    const [roles] = await queryInterface.sequelize.query('SELECT id, code FROM roles');
    const [permissions] = await queryInterface.sequelize.query('SELECT id, code FROM permissions');

    const roleMap = Object.fromEntries(roles.map((r) => [r.code, r.id]));
    const permMap = Object.fromEntries(permissions.map((p) => [p.code, p.id]));

    const matrix = {
      super_admin: Object.keys(permMap).filter((c) => c.startsWith('platform.')),
      moderator_event: ['platform.dashboard.read', 'platform.tenant.read', 'platform.event.moderate'],
      platform_finance: [
        'platform.dashboard.read',
        'platform.tenant.read',
        'platform.finance.manage',
        'platform.kyc.verify',
        'platform.payout.process',
        'platform.refund.process',
      ],
      customer_support: ['platform.dashboard.read', 'platform.support.manage'],
      marketing: ['platform.dashboard.read', 'platform.marketing.manage'],
      tenant_owner: Object.keys(permMap).filter(
        (c) => c.startsWith('tenant.') || c.startsWith('scanner.')
      ),
      tenant_admin: [
        'tenant.dashboard.read',
        'tenant.settings.manage',
        'tenant.team.read',
        'tenant.event.manage',
        'tenant.ticket.manage',
        'tenant.promo.manage',
        'tenant.report.read',
        'scanner.access',
        'scanner.checkin',
      ],
      tenant_finance: [
        'tenant.dashboard.read',
        'tenant.finance.read',
        'tenant.payout.request',
        'tenant.report.read',
      ],
      gate_staff: ['scanner.access', 'scanner.checkin'],
      buyer: ['buyer.ticket.read', 'buyer.order.create'],
    };

    const rolePermRows = [];
    for (const [roleCode, permCodes] of Object.entries(matrix)) {
      for (const permCode of permCodes) {
        rolePermRows.push({
          role_id: roleMap[roleCode],
          permission_id: permMap[permCode],
          created_at: now,
          updated_at: now,
        });
      }
    }

    await queryInterface.bulkInsert('role_permissions', rolePermRows);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('role_permissions', null, {});
    await queryInterface.bulkDelete('roles', null, {});
    await queryInterface.bulkDelete('permissions', null, {});
    await queryInterface.bulkDelete('subscription_plans', null, {});
  },
};
