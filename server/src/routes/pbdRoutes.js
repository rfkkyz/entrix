import { Router } from 'express';
import { body } from 'express-validator';
import { sequelize } from '../models/index.js';
import { authenticate, optionalAuthenticate } from '../middlewares/authenticate.js';
import { requireTenant } from '../middlewares/resolveTenant.js';
import { requirePermission } from '../middlewares/authorize.js';
import { validateRequest } from '../middlewares/validate.js';
import * as pbdService from '../services/pbdService.js';

const router = Router();

// Laporan Analitik Lanjutan (Perbandingan, Pivot, Window Function, CSV)
router.get('/reports/comparison', authenticate, async (req, res, next) => {
  try {
    const data = await pbdService.getMonthlyComparisonReport(req.tenant?.id || null);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
});

router.get('/reports/pivot', authenticate, async (req, res, next) => {
  try {
    const data = await pbdService.getPivotReportByStatus(req.tenant?.id || null);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
});

router.get('/reports/window-trends', authenticate, async (req, res, next) => {
  try {
    const data = await pbdService.getWindowTrendReport(req.tenant?.id || null);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
});

router.get('/reports/export.csv', authenticate, async (req, res, next) => {
  try {
    const csv = await pbdService.exportSalesCsv(req.tenant?.id || null);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="entrix-sales-report.csv"');
    return res.send(csv);
  } catch (error) {
    return next(error);
  }
});

// Impor Massal CSV Ticket Types
router.post(
  '/import/ticket-types',
  authenticate,
  requireTenant,
  requirePermission('tenant.event.manage'),
  [
    body('eventId').isInt().withMessage('eventId wajib angka.'),
    body('csvText').notEmpty().withMessage('csvText wajib diisi.'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const data = await pbdService.bulkImportTicketTypes({
        tenantId: req.tenant.id,
        eventId: req.body.eventId,
        csvText: req.body.csvText,
        userId: req.user.id,
      });
      return res.json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  }
);

// Retur / Refund Sebagian
router.post(
  '/orders/:orderId/refund',
  authenticate,
  requireTenant,
  requirePermission('tenant.order.read'),
  [
    body('orderItemId').isInt().withMessage('orderItemId wajib angka.'),
    body('returnQty').isInt({ min: 1 }).withMessage('returnQty minimal 1.'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const data = await pbdService.partialRefundOrder({
        orderId: Number(req.params.orderId),
        tenantId: req.tenant.id,
        orderItemId: Number(req.body.orderItemId),
        returnQty: Number(req.body.returnQty),
        userId: req.user.id,
        req,
      });
      return res.json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  }
);

// Periode Akuntansi Tertutup
router.get('/periods', authenticate, async (req, res, next) => {
  try {
    const data = await pbdService.listClosedPeriods(req.tenant?.id || null);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
});

router.post(
  '/periods/close',
  authenticate,
  [body('periodMonth').matches(/^\d{4}-\d{2}$/).withMessage('Format periode YYYY-MM.')],
  validateRequest,
  async (req, res, next) => {
    try {
      const data = await pbdService.closeAccountingPeriod({
        tenantId: req.tenant?.id || null,
        periodMonth: req.body.periodMonth,
        userId: req.user.id,
        notes: req.body.notes,
      });
      return res.status(201).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  }
);

// Diskusi / Komentar Event
router.get('/events/:eventId/comments', optionalAuthenticate, async (req, res, next) => {
  try {
    const [rows] = await sequelize.query(
      `SELECT c.id, c.content, c.parent_id, c.created_at, u.name AS author_name
       FROM event_comments c
       INNER JOIN users u ON u.id = c.user_id
       WHERE c.event_id = ? AND c.deleted_at IS NULL
       ORDER BY c.created_at DESC LIMIT 50`,
      { replacements: [Number(req.params.eventId)] }
    );
    return res.json({ success: true, data: rows });
  } catch (error) {
    return next(error);
  }
});

router.post(
  '/events/:eventId/comments',
  authenticate,
  [body('content').trim().isLength({ min: 2, max: 1000 }).withMessage('Komentar minimal 2 karakter.')],
  validateRequest,
  async (req, res, next) => {
    try {
      const [evRows] = await sequelize.query(`SELECT id, tenant_id FROM events WHERE id = ?`, {
        replacements: [Number(req.params.eventId)],
      });
      if (!evRows.length) {
        return res.status(404).json({ success: false, message: 'Event tidak ditemukan.' });
      }
      await sequelize.query(
        `INSERT INTO event_comments (tenant_id, event_id, user_id, parent_id, content, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
        {
          replacements: [
            evRows[0].tenant_id,
            evRows[0].id,
            req.user.id,
            req.body.parentId || null,
            req.body.content,
          ],
        }
      );
      return res.status(201).json({ success: true, message: 'Komentar ditambahkan.' });
    } catch (error) {
      return next(error);
    }
  }
);

// Outbound Webhook Test Dispatch (HMAC-SHA256)
router.post(
  '/webhooks/dispatch',
  authenticate,
  requireTenant,
  [
    body('eventType').trim().notEmpty(),
    body('targetUrl').isURL({ require_tld: false }),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const data = await pbdService.dispatchOutboundWebhook({
        tenantId: req.tenant.id,
        eventType: req.body.eventType,
        targetUrl: req.body.targetUrl,
        payload: req.body.payload || { sample: true },
      });
      return res.status(201).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  }
);

// Dwibahasa ID/EN & Cuaca Kota Venue
router.get('/i18n/:lang', async (req, res, next) => {
  try {
    const data = await pbdService.getTranslations(req.params.lang);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
});

router.get('/weather', async (req, res, next) => {
  try {
    const data = await pbdService.getCityWeatherCached(req.query.city || 'Jakarta');
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
});

export default router;
