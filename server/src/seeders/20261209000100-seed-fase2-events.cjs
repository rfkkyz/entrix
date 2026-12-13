'use strict';

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    const [tenants] = await queryInterface.sequelize.query('SELECT id, slug FROM tenants');
    const [users] = await queryInterface.sequelize.query('SELECT id, email FROM users');
    const tenantMap = Object.fromEntries(tenants.map((t) => [t.slug, t.id]));
    const userMap = Object.fromEntries(users.map((u) => [u.email, u.id]));

    const financeId = userMap['finance@entrix.id'] || userMap['admin@entrix.id'] || null;

    // 1. Lengkapi info sosial media tenant
    await queryInterface.sequelize.query(
      `UPDATE tenants SET
        instagram_url = 'https://instagram.com/konsernusantara',
        website_url = 'https://konsernusantara.id',
        whatsapp_contact = '628120000001'
      WHERE slug = 'konser-nusantara'`
    );
    await queryInterface.sequelize.query(
      `UPDATE tenants SET
        instagram_url = 'https://instagram.com/komunitaskreatifbdg',
        tiktok_url = 'https://tiktok.com/@komunitaskreatifbdg',
        whatsapp_contact = '628130000001'
      WHERE slug = 'komunitas-kreatif'`
    );

    // 2. Seed KYC terverifikasi untuk 2 tenant awal
    await queryInterface.bulkInsert('tenant_kycs', [
      {
        tenant_id: tenantMap['konser-nusantara'],
        legal_type: 'company',
        owner_name: 'Rama Owner Nusantara',
        id_number_masked: '3171********0001',
        id_card_url: '/uploads/seed/kyc-nusantara-ktp.png',
        npwp_number: '01.234.567.8-011.000',
        npwp_url: '/uploads/seed/kyc-nusantara-npwp.png',
        nib_or_deed_url: '/uploads/seed/kyc-nusantara-nib.pdf',
        status: 'verified',
        reviewed_by: financeId,
        reviewed_at: now,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: tenantMap['komunitas-kreatif'],
        legal_type: 'individual',
        owner_name: 'Alya Owner Kreatif',
        id_number_masked: '3273********0002',
        id_card_url: '/uploads/seed/kyc-kreatif-ktp.png',
        npwp_number: '09.876.543.2-422.000',
        status: 'verified',
        reviewed_by: financeId,
        reviewed_at: now,
        created_at: now,
        updated_at: now,
      },
    ]);

    // 3. Seed Venues
    await queryInterface.bulkInsert('venues', [
      {
        tenant_id: tenantMap['konser-nusantara'],
        name: 'Lapangan Wiradhika Secapa AD',
        address: 'Jl. Hegarmanah No. 152, Cidadap',
        city: 'Bandung',
        province: 'Jawa Barat',
        country: 'Indonesia',
        seating_mode: 'standing',
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: tenantMap['konser-nusantara'],
        name: 'Stadion Madya Gelora Bung Karno',
        address: 'Jl. Asia Afrika, Senayan, Tanah Abang',
        city: 'Jakarta',
        province: 'DKI Jakarta',
        country: 'Indonesia',
        seating_mode: 'standing',
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: tenantMap['komunitas-kreatif'],
        name: 'Creative Hub Dago',
        address: 'Jl. Ir. H. Juanda No. 98, Dago',
        city: 'Bandung',
        province: 'Jawa Barat',
        country: 'Indonesia',
        seating_mode: 'free_seating',
        created_at: now,
        updated_at: now,
      },
    ]);

    const [venues] = await queryInterface.sequelize.query('SELECT id, name FROM venues');
    const venueMap = Object.fromEntries(venues.map((v) => [v.name, v.id]));

    // 4. Seed 4 Events lintas format & status
    await queryInterface.bulkInsert('events', [
      {
        tenant_id: tenantMap['konser-nusantara'],
        venue_id: venueMap['Lapangan Wiradhika Secapa AD'],
        title: 'Darurat Pesta Bandung 2027',
        slug: 'darurat-pesta-bandung-2027',
        category: 'concert',
        event_format: 'offline',
        description:
          'Malam perayaan musik indie dan pop Indonesia dengan tata panggung imersif, kuliner lokal, dan sistem check-in QR dinamis anti-calo.',
        terms_and_conditions:
          '1. Wajib membawa identitas resmi sesuai nama pada tiket.\n2. Dilarang membawa senjata tajam, alkohol, dan drone.\n3. Gerbang dibuka pukul 15.00 WIB.',
        min_age: 17,
        refund_policy_type: 'refund_h_minus_7',
        refund_policy_notes: 'Pembeli dapat mengajukan refund hingga H-7 dengan potongan biaya admin 10%.',
        timezone: 'Asia/Jakarta',
        poster_url: '/uploads/seed/darurat-pesta.png',
        og_image_url: '/uploads/seed/darurat-pesta.png',
        fee_payer: 'buyer',
        is_featured: true,
        status: 'published',
        published_at: now,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: tenantMap['konser-nusantara'],
        venue_id: venueMap['Stadion Madya Gelora Bung Karno'],
        title: 'Nusantara Sound Festival 2027',
        slug: 'nusantara-sound-festival-2027',
        category: 'festival',
        event_format: 'offline',
        description:
          'Festival musik 2 hari penuh menampilkan lebih dari 25 musisi lintas generasi dari seluruh Nusantara di tiga panggung utama.',
        terms_and_conditions:
          'Tiket 2-Day Pass wajib ditukarkan menjadi gelang RFID saat hari pertama.',
        min_age: 15,
        refund_policy_type: 'organizer_cancel_only',
        refund_policy_notes: 'Tiket tidak dapat direfund kecuali acara dibatalkan oleh penyelenggara.',
        timezone: 'Asia/Jakarta',
        poster_url: '/uploads/seed/nusantara-sound.png',
        og_image_url: '/uploads/seed/nusantara-sound.png',
        fee_payer: 'buyer',
        is_featured: true,
        status: 'published',
        published_at: now,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: tenantMap['komunitas-kreatif'],
        venue_id: venueMap['Creative Hub Dago'],
        title: 'Workshop Desain Produk Digital Bandung',
        slug: 'workshop-desain-produk-digital-bandung',
        category: 'seminar',
        event_format: 'hybrid',
        description:
          'Sesi praktik langsung merancang antarmuka produk SaaS dan riset pengguna bersama praktisi desain Bandung. Tersedia tiket gratis maupun donasi sukarela.',
        terms_and_conditions: 'Peserta offline harap membawa laptop masing-masing.',
        min_age: null,
        refund_policy_type: 'non_refundable',
        refund_policy_notes: 'Tiket gratis dan donasi komunitas tidak dapat direfund.',
        timezone: 'Asia/Jakarta',
        poster_url: '/uploads/seed/workshop-desain.png',
        og_image_url: '/uploads/seed/workshop-desain.png',
        custom_form_schema: JSON.stringify([
          { name: 'instansi', label: 'Asal Kampus / Perusahaan', type: 'text', required: true },
          { name: 'ukuran_kaos', label: 'Ukuran Kaos', type: 'select', options: ['S', 'M', 'L', 'XL'], required: false },
        ]),
        fee_payer: 'organizer',
        is_featured: false,
        status: 'published',
        published_at: now,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: tenantMap['komunitas-kreatif'],
        venue_id: null,
        title: 'Webinar Arsitektur Event Modern 2027',
        slug: 'webinar-arsitektur-event-modern-2027',
        category: 'online',
        event_format: 'online',
        description:
          'Diskusi panel online tentang manajemen antrean war tiket dan pengalaman check-in bebas macet untuk promotor independen.',
        terms_and_conditions: 'Link streaming hanya tampil untuk pemilik tiket terkonfirmasi.',
        min_age: null,
        refund_policy_type: 'organizer_cancel_only',
        timezone: 'Asia/Jakarta',
        poster_url: '/uploads/seed/webinar-event.png',
        og_image_url: '/uploads/seed/webinar-event.png',
        streaming_url: 'https://meet.entrix.id/webinar-arsitektur-2027',
        fee_payer: 'buyer',
        is_featured: false,
        status: 'pending_review',
        published_at: null,
        created_at: now,
        updated_at: now,
      },
    ]);

    const [events] = await queryInterface.sequelize.query('SELECT id, slug, tenant_id FROM events');
    const eventMap = Object.fromEntries(events.map((e) => [e.slug, e]));

    // 5. Seed Event Sessions
    await queryInterface.bulkInsert('event_sessions', [
      {
        tenant_id: eventMap['darurat-pesta-bandung-2027'].tenant_id,
        event_id: eventMap['darurat-pesta-bandung-2027'].id,
        title: 'Main Show',
        start_at: new Date('2027-05-15T15:00:00+07:00'),
        end_at: new Date('2027-05-15T23:00:00+07:00'),
        is_recurring: false,
        sort_order: 1,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: eventMap['nusantara-sound-festival-2027'].tenant_id,
        event_id: eventMap['nusantara-sound-festival-2027'].id,
        title: 'Hari 1 — Opening Night',
        start_at: new Date('2027-07-10T14:00:00+07:00'),
        end_at: new Date('2027-07-10T23:00:00+07:00'),
        is_recurring: false,
        sort_order: 1,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: eventMap['nusantara-sound-festival-2027'].tenant_id,
        event_id: eventMap['nusantara-sound-festival-2027'].id,
        title: 'Hari 2 — Grand Finale',
        start_at: new Date('2027-07-11T14:00:00+07:00'),
        end_at: new Date('2027-07-11T23:30:00+07:00'),
        is_recurring: false,
        sort_order: 2,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: eventMap['workshop-desain-produk-digital-bandung'].tenant_id,
        event_id: eventMap['workshop-desain-produk-digital-bandung'].id,
        title: 'Sesi Praktik & Studi Kasus',
        start_at: new Date('2027-04-20T09:30:00+07:00'),
        end_at: new Date('2027-04-20T16:00:00+07:00'),
        is_recurring: false,
        sort_order: 1,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: eventMap['webinar-arsitektur-event-modern-2027'].tenant_id,
        event_id: eventMap['webinar-arsitektur-event-modern-2027'].id,
        title: 'Live Streaming Webinar',
        start_at: new Date('2027-06-05T19:00:00+07:00'),
        end_at: new Date('2027-06-05T21:00:00+07:00'),
        is_recurring: false,
        sort_order: 1,
        created_at: now,
        updated_at: now,
      },
    ]);

    const [sessions] = await queryInterface.sequelize.query('SELECT id, event_id, title FROM event_sessions');
    const festivalDay1 = sessions.find(
      (s) => s.event_id === eventMap['nusantara-sound-festival-2027'].id && s.title.includes('Hari 1')
    );

    // 6. Seed Ticket Types (early_bird, presale, normal, bundling 4 orang, free, pay_what_you_want)
    await queryInterface.bulkInsert('ticket_types', [
      {
        tenant_id: eventMap['darurat-pesta-bandung-2027'].tenant_id,
        event_id: eventMap['darurat-pesta-bandung-2027'].id,
        event_session_id: null,
        name: 'Festival Presale',
        description: 'Akses area festival berdiri (berlaku 1 orang)',
        pricing_type: 'paid',
        price: 150000,
        min_pwyw_price: 0,
        quota: 500,
        sold_count: 120,
        reserved_count: 0,
        bundle_size: 1,
        max_per_order: 4,
        max_per_user: 6,
        sale_stage: 'presale',
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: eventMap['darurat-pesta-bandung-2027'].tenant_id,
        event_id: eventMap['darurat-pesta-bandung-2027'].id,
        event_session_id: null,
        name: 'VIP Lounge + Fast Track',
        description: 'Area depan panggung, toilet khusus, dan jalur masuk ekspres',
        pricing_type: 'paid',
        price: 350000,
        min_pwyw_price: 0,
        quota: 150,
        sold_count: 30,
        reserved_count: 0,
        bundle_size: 1,
        max_per_order: 4,
        max_per_user: 4,
        sale_stage: 'normal',
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: eventMap['darurat-pesta-bandung-2027'].tenant_id,
        event_id: eventMap['darurat-pesta-bandung-2027'].id,
        event_session_id: null,
        name: 'Paket Rombongan 4 Orang',
        description: 'Bundling hemat 4 tiket Festival dengan link klaim untuk teman',
        pricing_type: 'paid',
        price: 540000,
        min_pwyw_price: 0,
        quota: 100,
        sold_count: 15,
        reserved_count: 0,
        bundle_size: 4,
        max_per_order: 2,
        max_per_user: 2,
        sale_stage: 'normal',
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: eventMap['nusantara-sound-festival-2027'].tenant_id,
        event_id: eventMap['nusantara-sound-festival-2027'].id,
        event_session_id: festivalDay1 ? festivalDay1.id : null,
        name: 'Day 1 Pass (Early Bird)',
        description: 'Berlaku untuk seluruh panggung di Hari 1',
        pricing_type: 'paid',
        price: 225000,
        min_pwyw_price: 0,
        quota: 800,
        sold_count: 200,
        reserved_count: 0,
        bundle_size: 1,
        max_per_order: 5,
        max_per_user: 5,
        sale_stage: 'early_bird',
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: eventMap['nusantara-sound-festival-2027'].tenant_id,
        event_id: eventMap['nusantara-sound-festival-2027'].id,
        event_session_id: null,
        name: '2-Day Festival Pass',
        description: 'Akses penuh Hari 1 & Hari 2',
        pricing_type: 'paid',
        price: 420000,
        min_pwyw_price: 0,
        quota: 1000,
        sold_count: 340,
        reserved_count: 0,
        bundle_size: 1,
        max_per_order: 4,
        max_per_user: 6,
        sale_stage: 'normal',
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: eventMap['workshop-desain-produk-digital-bandung'].tenant_id,
        event_id: eventMap['workshop-desain-produk-digital-bandung'].id,
        event_session_id: null,
        name: 'Tiket Komunitas (Gratis)',
        description: 'Gratis untuk anggota komunitas & mahasiswa',
        pricing_type: 'free',
        price: 0,
        min_pwyw_price: 0,
        quota: 120,
        sold_count: 45,
        reserved_count: 0,
        bundle_size: 1,
        max_per_order: 2,
        max_per_user: 2,
        sale_stage: 'normal',
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: eventMap['workshop-desain-produk-digital-bandung'].tenant_id,
        event_id: eventMap['workshop-desain-produk-digital-bandung'].id,
        event_session_id: null,
        name: 'Tiket Dukungan (Bayar Sesukanya)',
        description: 'Dukung komunitas kreatif Bandung dengan nominal pilihanmu (min Rp 20.000)',
        pricing_type: 'pay_what_you_want',
        price: 50000,
        min_pwyw_price: 20000,
        quota: 50,
        sold_count: 10,
        reserved_count: 0,
        bundle_size: 1,
        max_per_order: 2,
        max_per_user: 2,
        sale_stage: 'normal',
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: eventMap['webinar-arsitektur-event-modern-2027'].tenant_id,
        event_id: eventMap['webinar-arsitektur-event-modern-2027'].id,
        event_session_id: null,
        name: 'Akses Webinar Live',
        description: 'Link streaming Zoom/Meet + rekaman materi',
        pricing_type: 'free',
        price: 0,
        min_pwyw_price: 0,
        quota: 150,
        sold_count: 0,
        reserved_count: 0,
        bundle_size: 1,
        max_per_order: 1,
        max_per_user: 1,
        sale_stage: 'normal',
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ]);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('ticket_types', null, {});
    await queryInterface.bulkDelete('event_sessions', null, {});
    await queryInterface.bulkDelete('events', null, {});
    await queryInterface.bulkDelete('venues', null, {});
    await queryInterface.bulkDelete('tenant_kycs', null, {});
  },
};
