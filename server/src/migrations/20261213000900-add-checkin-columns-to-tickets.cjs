'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('tickets', 'wristband_redeemed_at', {
      type: Sequelize.DATE,
      allowNull: true,
    });
    await queryInterface.addColumn('tickets', 'wristband_redeemed_gate_id', {
      type: Sequelize.INTEGER.UNSIGNED,
      allowNull: true,
      references: { model: 'check_in_gates', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });
    await queryInterface.addColumn('tickets', 'reentry_state', {
      type: Sequelize.ENUM('outside', 'inside'),
      allowNull: false,
      defaultValue: 'outside',
    });
    await queryInterface.addColumn('tickets', 'last_checkin_gate_id', {
      type: Sequelize.INTEGER.UNSIGNED,
      allowNull: true,
      references: { model: 'check_in_gates', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('tickets', 'last_checkin_gate_id');
    await queryInterface.removeColumn('tickets', 'reentry_state');
    await queryInterface.removeColumn('tickets', 'wristband_redeemed_gate_id');
    await queryInterface.removeColumn('tickets', 'wristband_redeemed_at');
  },
};
