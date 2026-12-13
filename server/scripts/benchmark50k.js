/**
 * Generator Data Uji 50.000 Baris & Analisis EXPLAIN (PBD Kinerja)
 * Jalankan: node server/scripts/benchmark50k.js
 */
import 'dotenv/config';
import { sequelize } from '../src/config/db.js';

const TOTAL_ROWS = Number(process.env.ROW_COUNT || 50000);
const BATCH_SIZE = 1000;

async function main() {
  console.log(`[Benchmark] Memulai generator ${TOTAL_ROWS} baris orders...`);
  const [tenants] = await sequelize.query('SELECT id FROM tenants LIMIT 1');
  const [events] = await sequelize.query('SELECT id, tenant_id FROM events LIMIT 1');
  if (!tenants.length || !events.length) {
    console.error('Seed database terlebih dahulu (npm run db:seed).');
    process.exit(1);
  }
  const tenantId = events[0].tenant_id;
  const eventId = events[0].id;

  const t0 = Date.now();
  for (let offset = 0; offset < TOTAL_ROWS; offset += BATCH_SIZE) {
    const count = Math.min(BATCH_SIZE, TOTAL_ROWS - offset);
    const values = [];
    for (let i = 0; i < count; i += 1) {
      const idx = offset + i + 1;
      values.push(
        `(${tenantId}, ${eventId}, 'BENCH-${Date.now()}-${idx}', 'hash_${idx}', 'Bench User ${idx}', 'bench${idx}@entrix.test', '628120000${String(idx).padStart(4, '0')}', 100000, 0, 5000, 105000, 'buyer', 'paid', '2026-12', NOW(), NOW())`
      );
    }
    await sequelize.query(`
      INSERT INTO orders (
        tenant_id, event_id, order_number, access_token_hash, buyer_name, buyer_email,
        buyer_phone, subtotal_amount, discount_amount, platform_fee_amount, total_amount,
        fee_payer, status, period_month, created_at, updated_at
      ) VALUES ${values.join(',')}
    `);
  }
  console.log(`[Benchmark] Selesai insert ${TOTAL_ROWS} baris dalam ${Date.now() - t0} ms.`);

  const testQuery = `
    SELECT COUNT(*), COALESCE(SUM(total_amount), 0)
    FROM orders
    WHERE tenant_id = ${tenantId} AND status = 'paid' AND created_at >= '2026-01-01'
  `;

  const [explainBefore] = await sequelize.query(`EXPLAIN ${testQuery}`);
  const qStart1 = Date.now();
  await sequelize.query(testQuery);
  const dur1 = Date.now() - qStart1;

  try {
    await sequelize.query(
      'CREATE INDEX idx_orders_tenant_status_created ON orders (tenant_id, status, created_at)'
    );
  } catch {
    // Indeks sudah ada
  }

  const [explainAfter] = await sequelize.query(`EXPLAIN ${testQuery}`);
  const qStart2 = Date.now();
  await sequelize.query(testQuery);
  const dur2 = Date.now() - qStart2;

  console.log('\n=== EXPLAIN SEBELUM INDEKS ===');
  console.table(explainBefore);
  console.log(`Waktu eksekusi: ${dur1} ms`);

  console.log('\n=== EXPLAIN SESUDAH INDEKS ===');
  console.table(explainAfter);
  console.log(`Waktu eksekusi: ${dur2} ms`);

  await sequelize.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
