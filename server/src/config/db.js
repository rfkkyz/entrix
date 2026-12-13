import { Sequelize } from 'sequelize';
import mysql from 'mysql2/promise';
import { env } from './env.js';

const activeDbName = env.nodeEnv === 'test' ? env.db.testName : env.db.name;

// Instance utama Sequelize untuk seluruh aplikasi
export const sequelize = new Sequelize(activeDbName, env.db.user, env.db.pass, {
  host: env.db.host,
  port: env.db.port,
  dialect: env.db.dialect,
  timezone: '+07:00',
  logging: env.nodeEnv === 'development' ? false : false,
  dialectOptions: {
    charset: 'utf8mb4',
  },
  define: {
    underscored: true,
    timestamps: true,
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
  },
});

/**
 * Memastikan database tujuan sudah ada di MySQL/MariaDB.
 * Membantu pemula agar tidak perlu membuat database manual sebelum migrate.
 */
export async function ensureDatabaseExists(dbName = activeDbName) {
  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.pass,
  });

  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
  } finally {
    await connection.end();
  }
}
