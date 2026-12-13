'use strict';

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const nextYear = new Date(now.getTime() + 365 * 24 * 3600 * 1000);

    const [tenants] = await queryInterface.sequelize.query('SELECT id, slug FROM tenants');
    const [events] = await queryInterface.sequelize.query('SELECT id, slug FROM events');
    const tenantMap = Object.fromEntries(tenants.map((t) => [t.slug, t.id]));
    const eventMap = Object.fromEntries(events.map((e) => [e.slug, e.id]));

    await queryInterface.bulkInsert('promo_codes', [
      {
        tenant_id: tenantMap['konser-nusantara'],
        event_id: eventMap['darurat-pesta-bandung-2027'] || null,
        code: 'ENTRIXHEMAT',
        discount_type: 'percent',
        discount_value: 15,
        max_discount_amount: 50000,
        min_order_amount: 100000,
        quota: 200,
        used_count: 0,
        valid_from: now,
        valid_until: nextYear,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        tenant_id: tenantMap['konser-nusantara'],
        event_id: null,
        code: 'POTONG25K',
        discount_type: 'fixed',
        discount_value: 25000,
        max_discount_amount: null,
        min_order_amount: 150000,
        quota: 100,
        used_count: 0,
        valid_from: now,
        valid_until: nextYear,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ]);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('promo_codes', null, {});
  },
};
