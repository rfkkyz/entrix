const path = require('path');

// Mengarahkan Sequelize CLI ke lokasi file konfigurasi, model, migration, dan seeder
module.exports = {
  config: path.resolve(__dirname, 'src/config/database.cjs'),
  'models-path': path.resolve(__dirname, 'src/models'),
  'migrations-path': path.resolve(__dirname, 'src/migrations'),
  'seeders-path': path.resolve(__dirname, 'src/seeders'),
};
