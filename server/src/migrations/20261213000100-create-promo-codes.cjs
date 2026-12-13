'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('promo_codes', {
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
        allowNull: true,
        references: { model: 'events', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      code: {
        type: Sequelize.STRING(50),
        allowNull: false,
      },
      discount_type: {
        type: Sequelize.ENUM('percent', 'fixed'),
        allowNull: false,
        defaultValue: 'percent',
      },
      discount_value: {
        type: Sequelize.DECIMAL(14, 2),
        allowNull: false,
      },
      max_discount_amount: {
        type: Sequelize.DECIMAL(14, 2),
        allowNull: true,
      },
      min_order_amount: {
        type: Sequelize.DECIMAL(14, 2),
        allowNull: false,
        defaultValue: 0,
      },
      quota: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 100,
      },
      used_count: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
      applicable_ticket_type_ids: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      valid_from: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      valid_until: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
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

    await queryInterface.addIndex('promo_codes', ['tenant_id', 'code'], {
      unique: true,
      name: 'uniq_tenant_promo_code',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('promo_codes');
  },
};
