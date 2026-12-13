import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { configurePassport } from './config/passport.js';
import { resolveTenant } from './middlewares/resolveTenant.js';
import { generalApiLimiter } from './middlewares/rateLimiter.js';
import { renderSeoHtml } from './middlewares/seoRenderer.js';
import { requestLogger, logger } from './utils/logger.js';
import { TenantIsolationError } from './utils/tenantContext.js';
import { UPLOADS_ROOT } from './services/storageService.js';
import apiRoutes from './routes/index.js';
import seoRoutes from './routes/seoRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_DIST_DIR = path.resolve(__dirname, '../../client/dist');

export function createApp() {
  const app = express();

  // Keamanan header HTTP (CSP aktif + izinkan gambar uploads & script JSON-LD)
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'http:', 'https:'],
          connectSrc: ["'self'", 'http:', 'https:'],
          objectSrc: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  // Proteksi CSRF berbasis pemeriksaan Origin/Referer pada permintaan pengubah state
  app.use((req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.path.startsWith('/api/v1/webhooks')) {
      return next();
    }
    const origin = req.headers.origin;
    if (origin) {
      try {
        const url = new URL(origin);
        const base = env.appBaseDomain.toLowerCase();
        const ok =
          origin === env.clientUrl ||
          url.hostname === base ||
          url.hostname.endsWith(`.${base}`);
        if (!ok) {
          return res.status(403).json({
            success: false,
            message: 'Permintaan ditolak oleh pemeriksaan CSRF Origin.',
          });
        }
      } catch {
        return res.status(403).json({ success: false, message: 'Origin header tidak valid.' });
      }
    }
    return next();
  });

  // Izinkan origin utama dan subdomain tenant (mis. konser-nusantara.localhost:5173)
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        try {
          const url = new URL(origin);
          const base = env.appBaseDomain.toLowerCase();
          const isAllowed =
            origin === env.clientUrl ||
            url.hostname === base ||
            url.hostname.endsWith(`.${base}`);
          if (isAllowed) {
            return callback(null, true);
          }
        } catch {
          // Abaikan URL tidak valid
        }
        return callback(new Error('Origin tidak diizinkan oleh CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(configurePassport().initialize());
  app.use(generalApiLimiter);

  // Sajikan file upload lokal (poster, banner, KYC)
  app.use('/uploads', express.static(UPLOADS_ROOT));

  // Deteksi tenant dari subdomain, custom domain, atau header X-Tenant-Slug
  app.use(resolveTenant);
  app.use(requestLogger);

  // Sitemap.xml & robots.txt
  app.use(seoRoutes);

  // Endpoint REST API versi 1 dan versi 2 berdampingan
  app.use('/api/v1', apiRoutes);
  app.use('/api/v2/health', (_req, res) => {
    res.json({
      success: true,
      apiVersion: 'v2',
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });
  app.use('/api/v2', apiRoutes);

  // 404 Handler khusus untuk endpoint /api yang tidak ditemukan
  app.use('/api', (req, res) => {
    res.status(404).json({
      success: false,
      message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`,
    });
  });

  // Sajikan aset statis React (client/dist) jika sudah dibuild, selain index.html (ditangani seoRenderer)
  if (fs.existsSync(CLIENT_DIST_DIR)) {
    app.use(express.static(CLIENT_DIST_DIR, { index: false }));
  }

  // SSR Meta Tag Open Graph, Twitter Card, JSON-LD Event, dan noindex untuk route frontend
  app.use(renderSeoHtml);

  // Global Error Handler
  app.use((err, req, res, _next) => {
    const statusCode =
      err instanceof TenantIsolationError ? 403 : err.statusCode || 500;

    if (statusCode >= 500) {
      logger.error('Unhandled server error', {
        path: req.originalUrl,
        error: err.message,
      });
    }

    res.status(statusCode).json({
      success: false,
      message: err.message || 'Terjadi kesalahan pada server.',
    });
  });

  return app;
}
