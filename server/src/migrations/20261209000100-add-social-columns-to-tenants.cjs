'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('tenants', 'instagram_url', {
      type: Sequelize.STRING(300),
      allowNull: true,
    });
    await queryInterface.addColumn('tenants', 'tiktok_url', {
      type: Sequelize.STRING(300),
      allowNull: true,
    });
    await queryInterface.addColumn('tenants', 'website_url', {
      type: Sequelize.STRING(300),
      allowNull: true,
    });
    await queryInterface.addColumn('tenants', 'whatsapp_contact', {
      type: Sequelize.STRING(30),
      allowNull: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('tenants', 'whatsapp_contact');
    await queryInterface.removeColumn('tenants', 'website_url');
    await queryInterface.removeColumn('tenants', 'tiktok_url');
    await queryInterface.removeColumn('tenants', 'instagram_url');
  },
};
