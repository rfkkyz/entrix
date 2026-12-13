import { createApp } from './app.js';
import { env } from './config/env.js';
import { sequelize } from './models/index.js';
import { ensureSeedPosterExists } from './services/storageService.js';
import { expireStaleOrders } from './services/checkoutService.js';
import { logger } from './utils/logger.js';

export async function generateSeedMediaAssets() {
  await Promise.all([
    ensureSeedPosterExists({
      filename: 'darurat-pesta.png',
      title: 'Darurat Pesta Bandung 2027',
      subtitle: '15 Mei 2027 • Lapangan Wiradhika, Bandung',
      bgHex: '#4F46E5',
    }),
    ensureSeedPosterExists({
      filename: 'nusantara-sound.png',
      title: 'Nusantara Sound Festival 2027',
      subtitle: '10-11 Juli 2027 • Stadion Madya GBK, Jakarta',
      bgHex: '#7C3AED',
    }),
    ensureSeedPosterExists({
      filename: 'workshop-desain.png',
      title: 'Workshop Desain Produk Digital',
      subtitle: '20 April 2027 • Creative Hub Dago, Bandung',
      bgHex: '#0D9488',
    }),
    ensureSeedPosterExists({
      filename: 'webinar-event.png',
      title: 'Webinar Arsitektur Event Modern',
      subtitle: '5 Juni 2027 • Online Event',
      bgHex: '#0284C7',
    }),
  ]);
}

async function startServer() {
  try {
    await sequelize.authenticate();
    logger.info('Koneksi database MySQL/MariaDB berhasil.');
    await generateSeedMediaAssets();

    const app = createApp();
    app.listen(env.port, () => {
      logger.info(`${env.appName} API berjalan di http://localhost:${env.port}`);
    });

    // Sweeper berkala tiap 60 detik untuk melepas stok pesanan yang kedaluwarsa
    const expiryTimer = setInterval(() => {
      expireStaleOrders().catch((err) => {
        logger.error('Gagal menjalankan sweeper order kedaluwarsa', { error: err.message });
      });
    }, 60 * 1000);
    expiryTimer.unref();
  } catch (error) {
    logger.error('Gagal menjalankan server', { error: error.message });
    process.exit(1);
  }
}

startServer();
