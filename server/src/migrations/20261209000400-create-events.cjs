'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('events', {
      id: {
        type: Sequelize.INTEGER.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      tenant_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: {
          model: 'tenants',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      venue_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: {
          model: 'venues',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      title: {
        type: Sequelize.STRING(200),
        allowNull: false,
      },
      slug: {
        type: Sequelize.STRING(220),
        allowNull: false,
        unique: true,
      },
      category: {
        type: Sequelize.ENUM('concert', 'festival', 'seminar', 'sports', 'exhibition', 'online'),
        allowNull: false,
        defaultValue: 'concert',
      },
      event_format: {
        type: Sequelize.ENUM('offline', 'online', 'hybrid'),
        allowNull: false,
        defaultValue: 'offline',
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      terms_and_conditions: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      min_age: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
      },
      refund_policy_type: {
        type: Sequelize.ENUM('non_refundable', 'refund_h_minus_7', 'partial_refund', 'organizer_cancel_only'),
        allowNull: false,
        defaultValue: 'organizer_cancel_only',
      },
      refund_policy_notes: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      timezone: {
        type: Sequelize.STRING(60),
        allowNull: false,
        defaultValue: 'Asia/Jakarta',
      },
      poster_url: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      og_image_url: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      banner_url: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      streaming_url: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      custom_form_schema: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      fee_payer: {
        type: Sequelize.ENUM('buyer', 'organizer'),
        allowNull: false,
        defaultValue: 'buyer',
      },
      is_featured: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      status: {
        type: Sequelize.ENUM('draft', 'pending_review', 'published', 'sales_closed', 'completed', 'cancelled'),
        allowNull: false,
        defaultValue: 'draft',
      },
      rejection_reason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      published_at: {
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
      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
    });

    await queryInterface.addIndex('events', ['tenant_id', 'status']);
    await queryInterface.addIndex('events', ['status', 'category']);
    await queryInterface.addIndex('events', ['is_featured', 'status']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('events');
  },
};
