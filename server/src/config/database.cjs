const path = require('path');
const dotenv = require('dotenv');

// Memuat .env dari root repository untuk Sequelize CLI
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const sharedOptions = {
  username: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || null,
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  dialect: process.env.DB_DIALECT || 'mysql',
  timezone: '+07:00',
  logging: false,
  dialectOptions: {
    charset: 'utf8mb4',
  },
  define: {
    underscored: true,
    timestamps: true,
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
  },
};

module.exports = {
  development: {
    ...sharedOptions,
    database: process.env.DB_NAME || 'entrix_dev',
  },
  test: {
    ...sharedOptions,
    database: process.env.DB_TEST_NAME || 'entrix_test',
  },
  production: {
    ...sharedOptions,
    database: process.env.DB_NAME || 'entrix_prod',
    pool: {
      max: 20,
      min: 2,
      acquire: 30000,
      idle: 10000,
    },
  },
};
