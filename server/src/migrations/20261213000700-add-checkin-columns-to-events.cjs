'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('events', 'qr_mode', {
      type: Sequelize.ENUM('dynamic_only', 'dynamic_with_pdf_fallback'),
      allowNull: false,
      defaultValue: 'dynamic_with_pdf_fallback',
    });
    await queryInterface.addColumn('events', 'allow_reentry', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('events', 'allow_reentry');
    await queryInterface.removeColumn('events', 'qr_mode');
  },
};
