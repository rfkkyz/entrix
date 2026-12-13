import { ensureDatabaseExists } from '../config/db.js';
import { env } from '../config/env.js';

// Script utilitas untuk membuat database dev & test otomatis jika belum ada
async function main() {
  await ensureDatabaseExists(env.db.name);
  await ensureDatabaseExists(env.db.testName);
  console.log(`Database '${env.db.name}' dan '${env.db.testName}' siap digunakan.`);
}

main().catch((err) => {
  console.error('Gagal menginisialisasi database:', err.message);
  process.exit(1);
});
