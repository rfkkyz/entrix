'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('payments', {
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
      provider: {
        type: Sequelize.ENUM('sandbox', 'midtrans', 'xendit'),
        allowNull: false,
        defaultValue: 'sandbox',
      },
      payment_method: {
        type: Sequelize.ENUM(
          'qris',
          'va_bca',
          'va_bni',
          'va_bri',
          'va_mandiri',
          'gopay',
          'ovo',
          'dana',
          'shopeepay',
          'credit_card',
          'free'
        ),
        allowNull: false,
        defaultValue: 'qris',
      },
      external_reference: {
        type: Sequelize.STRING(120),
        allowNull: true,
      },
      idempotency_key: {
        type: Sequelize.STRING(120),
        allowNull: true,
        unique: true,
      },
      amount: {
        type: Sequelize.DECIMAL(14, 2),
        allowNull: false,
      },
      status: {
        type: Sequelize.ENUM('pending', 'paid', 'failed', 'expired'),
        allowNull: false,
        defaultValue: 'pending',
      },
      payment_instruction_json: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      raw_webhook_json: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      paid_at: {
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

    await queryInterface.addIndex('payments', ['order_id']);
    await queryInterface.addIndex('payments', ['tenant_id']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('payments');
  },
};
