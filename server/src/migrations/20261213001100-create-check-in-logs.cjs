'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('check_in_logs', {
      id: {
        type: Sequelize.INTEGER.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      tenant_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'tenants', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      event_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'events', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      ticket_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: { model: 'tickets', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      ticket_code: {
        type: Sequelize.STRING(50),
        allowNull: true,
      },
      gate_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'check_in_gates', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      staff_user_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      scanner_device_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: { model: 'scanner_devices', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      action: {
        type: Sequelize.ENUM('checkin', 'wristband_redeem', 'reentry_in', 'reentry_out'),
        allowNull: false,
        defaultValue: 'checkin',
      },
      result: {
        type: Sequelize.ENUM(
          'valid',
          'already_used',
          'invalid',
          'wrong_event',
          'wrong_gate',
          'wrong_day',
          'conflict'
        ),
        allowNull: false,
      },
      client_scan_id: {
        type: Sequelize.STRING(100),
        allowNull: true,
        unique: true,
      },
      is_offline_scan: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      scanned_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      synced_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      notes: {
        type: Sequelize.STRING(300),
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
    });

    await queryInterface.addIndex('check_in_logs', ['tenant_id', 'event_id', 'scanned_at']);
    await queryInterface.addIndex('check_in_logs', ['gate_id', 'result']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('check_in_logs');
  },
};
