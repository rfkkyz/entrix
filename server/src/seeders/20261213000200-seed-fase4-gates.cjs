'use strict';

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const [events] = await queryInterface.sequelize.query('SELECT id, slug, tenant_id FROM events');
    const [ticketTypes] = await queryInterface.sequelize.query(
      'SELECT id, event_id, name FROM ticket_types'
    );

    const eventMap = Object.fromEntries(events.map((e) => [e.slug, e]));
    const darurat = eventMap['darurat-pesta-bandung-2027'];
    const festival = eventMap['nusantara-sound-festival-2027'];
    const workshop = eventMap['workshop-desain-produk-digital-bandung'];

    const vipTicket = ticketTypes.find(
      (t) => darurat && t.event_id === darurat.id && t.name.includes('VIP')
    );

    const rows = [];
    if (darurat) {
      rows.push(
        {
          tenant_id: darurat.tenant_id,
          event_id: darurat.id,
          name: 'Gerbang Utama Festival',
          gate_type: 'entry',
          allow_reentry: true,
          allowed_ticket_type_ids: null,
          is_active: true,
          created_at: now,
          updated_at: now,
        },
        {
          tenant_id: darurat.tenant_id,
          event_id: darurat.id,
          name: 'Pintu VIP Lounge',
          gate_type: 'entry',
          allow_reentry: false,
          allowed_ticket_type_ids: vipTicket ? JSON.stringify([vipTicket.id]) : null,
          is_active: true,
          created_at: now,
          updated_at: now,
        },
        {
          tenant_id: darurat.tenant_id,
          event_id: darurat.id,
          name: 'Booth Penukaran Gelang',
          gate_type: 'wristband_redeem',
          allow_reentry: false,
          allowed_ticket_type_ids: null,
          is_active: true,
          created_at: now,
          updated_at: now,
        }
      );
    }

    if (festival) {
      rows.push({
        tenant_id: festival.tenant_id,
        event_id: festival.id,
        name: 'Gate A Stadion Madya',
        gate_type: 'entry',
        allow_reentry: true,
        allowed_ticket_type_ids: null,
        is_active: true,
        created_at: now,
        updated_at: now,
      });
    }

    if (workshop) {
      rows.push({
        tenant_id: workshop.tenant_id,
        event_id: workshop.id,
        name: 'Meja Registrasi Dago',
        gate_type: 'entry',
        allow_reentry: false,
        allowed_ticket_type_ids: null,
        is_active: true,
        created_at: now,
        updated_at: now,
      });
    }

    if (rows.length > 0) {
      await queryInterface.bulkInsert('check_in_gates', rows);
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('check_in_gates', null, {});
  },
};
