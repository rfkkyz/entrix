import { Router } from 'express';
import { Event, Tenant } from '../models/index.js';
import { env } from '../config/env.js';

const router = Router();

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

router.get('/robots.txt', (req, res) => {
  const baseUrl = (env.appPublicUrl || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const content = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /tenant',
    'Disallow: /scanner',
    'Disallow: /checkout',
    'Disallow: /my-tickets',
    'Disallow: /api',
    `Sitemap: ${baseUrl}/sitemap.xml`,
    '',
  ].join('\n');

  res.type('text/plain').send(content);
});

router.get('/sitemap.xml', async (req, res, next) => {
  try {
    const baseUrl = (env.appPublicUrl || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

    const [tenants, events] = await Promise.all([
      Tenant.findAll({
        where: { status: 'active' },
        attributes: ['slug', 'updatedAt'],
      }),
      Event.findAll({
        where: { status: 'published' },
        allowCrossTenant: true,
        attributes: ['slug', 'updatedAt'],
      }),
    ]);

    const urls = [
      { loc: `${baseUrl}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${baseUrl}/events`, changefreq: 'daily', priority: '0.9' },
      ...tenants.map((t) => ({
        loc: `${baseUrl}/o/${t.slug}`,
        lastmod: new Date(t.updatedAt || Date.now()).toISOString(),
        changefreq: 'weekly',
        priority: '0.8',
      })),
      ...events.map((e) => ({
        loc: `${baseUrl}/event/${e.slug}`,
        lastmod: new Date(e.updatedAt || Date.now()).toISOString(),
        changefreq: 'daily',
        priority: '0.9',
      })),
    ];

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map((u) => {
        const parts = [`    <loc>${escapeXml(u.loc)}</loc>`];
        if (u.lastmod) parts.push(`    <lastmod>${escapeXml(u.lastmod)}</lastmod>`);
        if (u.changefreq) parts.push(`    <changefreq>${u.changefreq}</changefreq>`);
        if (u.priority) parts.push(`    <priority>${u.priority}</priority>`);
        return `  <url>\n${parts.join('\n')}\n  </url>`;
      }),
      '</urlset>',
    ].join('\n');

    res.type('application/xml').send(xml);
  } catch (error) {
    next(error);
  }
});

export default router;
