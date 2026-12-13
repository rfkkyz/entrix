'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('tickets', {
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
      order_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'orders', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      order_item_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'order_items', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      event_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'events', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      ticket_type_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'ticket_types', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      owner_user_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      ticket_code: {
        type: Sequelize.STRING(50),
        allowNull: false,
        unique: true,
      },
      qr_secret_encrypted: {
        type: Sequelize.STRING(300),
        allowNull: false,
      },
      static_qr_signature: {
        type: Sequelize.STRING(128),
        allowNull: false,
      },
      holder_name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      holder_email: {
        type: Sequelize.STRING(180),
        allowNull: false,
      },
      holder_phone: {
        type: Sequelize.STRING(30),
        allowNull: true,
      },
      holder_id_number_masked: {
        type: Sequelize.STRING(32),
        allowNull: true,
      },
      custom_answers_json: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      status: {
        type: Sequelize.ENUM('active', 'checked_in', 'transferred', 'cancelled', 'refunded'),
        allowNull: false,
        defaultValue: 'active',
      },
      checked_in_at: {
        type: Sequelize.DATE,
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

    await queryInterface.addIndex('tickets', ['tenant_id', 'event_id']);
    await queryInterface.addIndex('tickets', ['owner_user_id', 'status']);
    await queryInterface.addIndex('tickets', ['holder_email']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('tickets');
  },
};
