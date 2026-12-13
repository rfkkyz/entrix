import { Tenant, TenantDomain, SubscriptionPlan } from '../models/index.js';
import { env } from '../config/env.js';
import { runWithTenantContext } from '../utils/tenantContext.js';

const RESERVED_SUBDOMAINS = new Set(['www', 'api', 'admin', 'app', 'scanner']);

/**
 * Mengekstrak slug subdomain dari header Host (contoh: konser-nusantara.localhost:5173 -> konser-nusantara).
 */
function extractSubdomainSlug(hostHeader) {
  if (!hostHeader) return null;
  const hostname = hostHeader.split(':')[0].toLowerCase();
  const baseDomain = env.appBaseDomain.toLowerCase();

  if (hostname === baseDomain || hostname === '127.0.0.1') {
    return null;
  }

  if (hostname.endsWith(`.${baseDomain}`)) {
    const sub = hostname.slice(0, -(baseDomain.length + 1));
    if (sub && !sub.includes('.') && !RESERVED_SUBDOMAINS.has(sub)) {
      return sub;
    }
  }

  return null;
}

/**
 * Middleware multi-tenant: mendeteksi tenant aktif dari:
 * 1. Header X-Tenant-Slug atau parameter :tenantSlug (untuk API dashboard/etalase)
 * 2. Custom domain terverifikasi pada header Host
 * 3. Subdomain pada header Host
 * Lalu menyimpan hasilnya ke `req.tenant` dan AsyncLocalStorage `tenantContext`.
 */
export async function resolveTenant(req, res, next) {
  try {
    let tenant = null;

    const explicitSlug =
      req.params?.tenantSlug ||
      req.headers['x-tenant-slug'] ||
      req.query?.tenant ||
      null;

    if (explicitSlug) {
      tenant = await Tenant.findOne({
        where: { slug: String(explicitSlug).toLowerCase().trim() },
        include: [{ model: SubscriptionPlan, as: 'plan' }],
      });
    } else {
      const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || '';
      const hostname = hostHeader.split(':')[0].toLowerCase();

      // Cek custom domain atau domain penuh terlebih dahulu
      if (hostname && hostname !== env.appBaseDomain && hostname !== '127.0.0.1') {
        const domainRecord = await TenantDomain.findOne({
          where: { domain: hostname, is_verified: true },
          allowCrossTenant: true,
          include: [
            {
              model: Tenant,
              as: 'tenant',
              include: [{ model: SubscriptionPlan, as: 'plan' }],
            },
          ],
        });

        if (domainRecord?.tenant) {
          tenant = domainRecord.tenant;
        } else {
          // Fallback cek subdomain dari APP_BASE_DOMAIN
          const subSlug = extractSubdomainSlug(hostHeader);
          if (subSlug) {
            tenant = await Tenant.findOne({
              where: { slug: subSlug },
              include: [{ model: SubscriptionPlan, as: 'plan' }],
            });
          }
        }
      }
    }

    req.tenant = tenant || null;

    return runWithTenantContext(
      {
        tenantId: tenant?.id || null,
        tenantSlug: tenant?.slug || null,
        allowCrossTenant: false,
      },
      next
    );
  } catch (error) {
    return next(error);
  }
}

/**
 * Memastikan request memiliki tenant aktif yang valid dan tidak ditangguhkan.
 */
export function requireTenant(req, res, next) {
  if (!req.tenant) {
    return res.status(404).json({
      success: false,
      message: 'Penyelenggara (tenant) tidak ditemukan atau header X-Tenant-Slug belum dikirim.',
    });
  }

  if (req.tenant.status === 'suspended') {
    return res.status(403).json({
      success: false,
      message: 'Akun penyelenggara ini sedang ditangguhkan.',
    });
  }

  return next();
}
