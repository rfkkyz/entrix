import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureDatabaseExists } from '../../src/config/db.js';
import { env } from '../../src/config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverRoot = path.resolve(__dirname, '../..');
const sequelizeScript = path.join(serverRoot, 'node_modules', 'sequelize-cli', 'lib', 'sequelize');

export async function resetTestDatabase() {
  if (process.env.__TIKETKU_TEST_DB_READY === '1') return;
  await ensureDatabaseExists(env.db.testName);

  const execOpts = {
    cwd: serverRoot,
    env: { ...process.env, NODE_ENV: 'test' },
    stdio: 'pipe',
  };

  execFileSync(process.execPath, [sequelizeScript, 'db:migrate:undo:all', '--env', 'test', '--options-path', '.sequelizerc.cjs'], execOpts);
  execFileSync(process.execPath, [sequelizeScript, 'db:migrate', '--env', 'test', '--options-path', '.sequelizerc.cjs'], execOpts);
  execFileSync(process.execPath, [sequelizeScript, 'db:seed:all', '--env', 'test', '--options-path', '.sequelizerc.cjs'], execOpts);
  process.env.__TIKETKU_TEST_DB_READY = '1';
}
