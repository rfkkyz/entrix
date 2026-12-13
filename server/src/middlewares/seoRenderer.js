import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { getPublicEventBySlug } from '../services/eventService.js';
import { getPublicTenantBySlug } from '../services/tenantService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_DIST_INDEX = path.resolve(__dirname, '../../../client/dist/index.html');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

function toAbsoluteUrl(urlOrPath, baseUrl) {
  if (!urlOrPath) return '';
  if (/^https?:\/\//i.test(urlOrPath)) return urlOrPath;
  const cleanBase = baseUrl.replace(/\/$/, '');
  const cleanPath = urlOrPath.startsWith('/') ? urlOrPath : `/${urlOrPath}`;
  return `${cleanBase}${cleanPath}`;
}

function formatIdr(amount) {
  return new Intl.NumberFormat('id-ID').format(Number(amount || 0));
}

function formatDateIndo(dateInput, timezone = 'Asia/Jakarta') {
  if (!dateInput) return '';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: timezone,
    }).format(new Date(dateInput));
  } catch {
    return new Date(dateInput).toISOString();
  }
}

async function loadBaseHtmlTemplate() {
  try {
    return await fs.readFile(CLIENT_DIST_INDEX, 'utf8');
  } catch {
    return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(env.appName)} — ${escapeHtml(env.appSlogan)}</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;
  }
}

function buildMetaHeadBlock({
  title,
  description,
  url,
  image,
  type = 'website',
  noindex = false,
  jsonLd = null,
}) {
  const lines = [
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    noindex ? `<meta name="robots" content="noindex, nofollow" />` : `<meta name="robots" content="index, follow" />`,
    `<meta property="og:site_name" content="${escapeHtml(env.appName)}" />`,
    `<meta property="og:type" content="${escapeHtml(type)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(url)}" />`,
    ...(image
      ? [
          `<meta property="og:image" content="${escapeHtml(image)}" />`,
          `<meta property="og:image:width" content="1200" />`,
          `<meta property="og:image:height" content="630" />`,
        ]
      : []),
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    ...(image ? [`<meta name="twitter:image" content="${escapeHtml(image)}" />`] : []),
  ];

  if (jsonLd) {
    lines.push(`<script type="application/ld+json">${safeJsonLd(jsonLd)}</script>`);
  }

  return lines.join('\n    ');
}

function injectMetaIntoHtml(html, title, metaBlock) {
  let result = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  result = result.replace('</head>', `    ${metaBlock}\n  </head>`);
  return result;
}

/**
 * Middleware SSR Meta Tag & JSON-LD untuk halaman publik penting dan `noindex` untuk area privat.
 */
export async function renderSeoHtml(req, res, next) {
  if (req.method !== 'GET') return next();
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
  if (req.path === '/sitemap.xml' || req.path === '/robots.txt') return next();

  const requestBaseUrl = `${req.protocol}://${req.get('host')}` || env.appPublicUrl;
  const canonicalBase = env.appPublicUrl || requestBaseUrl;
  const currentPath = req.path;

  const isPrivateRoute =
    currentPath.startsWith('/admin') ||
    currentPath.startsWith('/tenant') ||
    currentPath.startsWith('/scanner') ||
    currentPath.startsWith('/checkout') ||
    currentPath.startsWith('/my-tickets');

  try {
    const templateHtml = await loadBaseHtmlTemplate();

    // 1. Halaman Detail Event (/event/:slug)
    const eventMatch = currentPath.match(/^\/event\/([a-z0-9-]+)\/?$/i);
    if (eventMatch) {
      const slug = eventMatch[1];
      try {
        const event = await getPublicEventBySlug(slug);
        const firstSession = event.sessions?.[0];
        const lastSession = event.sessions?.[event.sessions.length - 1];
        const dateLabel = firstSession
          ? formatDateIndo(firstSession.start_at, event.timezone)
          : 'Jadwal menyusul';
        const locationLabel =
          event.event_format === 'online'
            ? 'Online Event'
            : [event.venue?.name, event.venue?.city].filter(Boolean).join(', ') || 'Indonesia';
        const priceLabel = event.is_free_event
          ? 'Gratis'
          : `Mulai Rp ${formatIdr(event.starting_price_all_in)}`;

        const title = `${event.title} | ${env.appName}`;
        const description = `${dateLabel} • ${locationLabel} • ${priceLabel}. ${String(event.description || '').slice(0, 110)}`;
        const image = toAbsoluteUrl(event.og_image_url || event.poster_url, requestBaseUrl);
        const pageUrl = `${canonicalBase.replace(/\/$/, '')}/event/${event.slug}`;

        const jsonLd = {
          '@context': 'https://schema.org',
          '@type': 'Event',
          name: event.title,
          description: event.description,
          startDate: firstSession?.start_at ? new Date(firstSession.start_at).toISOString() : undefined,
          endDate: lastSession?.end_at ? new Date(lastSession.end_at).toISOString() : undefined,
          eventStatus: 'https://schema.org/EventScheduled',
          eventAttendanceMode:
            event.event_format === 'online'
              ? 'https://schema.org/OnlineEventAttendanceMode'
              : event.event_format === 'hybrid'
                ? 'https://schema.org/MixedEventAttendanceMode'
                : 'https://schema.org/OfflineEventAttendanceMode',
          location:
            event.event_format === 'online'
              ? { '@type': 'VirtualLocation', url: pageUrl }
              : {
                  '@type': 'Place',
                  name: event.venue?.name || locationLabel,
                  address: {
                    '@type': 'PostalAddress',
                    streetAddress: event.venue?.address || '',
                    addressLocality: event.venue?.city || '',
                    addressCountry: 'ID',
                  },
                },
          image: image ? [image] : undefined,
          organizer: event.tenant
            ? {
                '@type': 'Organization',
                name: event.tenant.name,
                url: `${canonicalBase.replace(/\/$/, '')}/o/${event.tenant.slug}`,
              }
            : undefined,
          offers: {
            '@type': 'Offer',
            priceCurrency: env.defaultCurrency,
            price: event.starting_price_all_in || 0,
            availability: event.is_sold_out
              ? 'https://schema.org/SoldOut'
              : 'https://schema.org/InStock',
            url: pageUrl,
          },
        };

        const metaBlock = buildMetaHeadBlock({
          title,
          description,
          url: pageUrl,
          image,
          jsonLd,
        });
        return res.status(200).type('html').send(injectMetaIntoHtml(templateHtml, title, metaBlock));
      } catch {
        // Fallback jika event tidak ditemukan, tetap kirim SPA HTML
      }
    }

    // 2. Halaman Etalase Tenant (/o/:slug atau subdomain aktif)
    const tenantMatch = currentPath.match(/^\/o\/([a-z0-9-]+)\/?$/i);
    const tenantSlug = tenantMatch?.[1] || (currentPath === '/' && req.tenant ? req.tenant.slug : null);
    if (tenantSlug) {
      try {
        const tenant = await getPublicTenantBySlug(tenantSlug);
        const title = `${tenant.name} — Etalase Event | ${env.appName}`;
        const description =
          tenant.description || `Lihat seluruh event resmi dari ${tenant.name} di ${env.appName}.`;
        const image = toAbsoluteUrl(
          tenant.banner_url || tenant.logo_url || tenant.events?.[0]?.og_image_url,
          requestBaseUrl
        );
        const pageUrl = `${canonicalBase.replace(/\/$/, '')}/o/${tenant.slug}`;

        const metaBlock = buildMetaHeadBlock({
          title,
          description,
          url: pageUrl,
          image,
        });
        return res.status(200).type('html').send(injectMetaIntoHtml(templateHtml, title, metaBlock));
      } catch {
        // Fallback ke SPA
      }
    }

    // 3. Halaman Privat (noindex) atau Beranda/Umum
    const title = isPrivateRoute
      ? `${env.appName} Workspace`
      : `${env.appName} — ${env.appSlogan}`;
    const description = isPrivateRoute
      ? `Area manajemen ${env.appName}`
      : `Temukan dan beli tiket konser, festival, seminar, dan workshop resmi secara transparan di ${env.appName}.`;
    const metaBlock = buildMetaHeadBlock({
      title,
      description,
      url: `${canonicalBase.replace(/\/$/, '')}${currentPath}`,
      noindex: isPrivateRoute,
    });

    return res.status(200).type('html').send(injectMetaIntoHtml(templateHtml, title, metaBlock));
  } catch (error) {
    return next(error);
  }
}
