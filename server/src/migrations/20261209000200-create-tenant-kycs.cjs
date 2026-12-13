'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('tenant_kycs', {
      id: {
        type: Sequelize.INTEGER.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      tenant_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        unique: true,
        references: {
          model: 'tenants',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      legal_type: {
        type: Sequelize.ENUM('individual', 'company'),
        allowNull: false,
        defaultValue: 'individual',
      },
      owner_name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      id_number_masked: {
        type: Sequelize.STRING(32),
        allowNull: false,
      },
      id_card_url: {
        type: Sequelize.STRING(500),
        allowNull: false,
      },
      npwp_number: {
        type: Sequelize.STRING(40),
        allowNull: true,
      },
      npwp_url: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      nib_or_deed_url: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      status: {
        type: Sequelize.ENUM('pending', 'verified', 'rejected'),
        allowNull: false,
        defaultValue: 'pending',
      },
      rejection_reason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      reviewed_by: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      reviewed_at: {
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
  },

  async down(queryInterface) {
    await queryInterface.dropTable('tenant_kycs');
  },
};
