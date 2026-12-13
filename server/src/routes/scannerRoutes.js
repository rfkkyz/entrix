import { Router } from 'express';
import { body } from 'express-validator';
import * as scannerController from '../controllers/scannerController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireTenant } from '../middlewares/resolveTenant.js';
import { requirePermission } from '../middlewares/authorize.js';
import { validateRequest } from '../middlewares/validate.js';
import { authRateLimiter } from '../middlewares/rateLimiter.js';

const router = Router();

// Endpoint publik untuk Gate Staff menerima undangan link/QR tanpa akun penuh
router.post(
  '/invite/accept',
  authRateLimiter,
  [body('token').trim().notEmpty().withMessage('Token undangan wajib diisi.')],
  validateRequest,
  scannerController.acceptInvite
);

// Seluruh endpoint scan di bawah wajib login & konteks tenant
router.use(authenticate, requireTenant);

router.get('/status', requirePermission('scanner.access'), scannerController.getScannerStatus);
router.get('/events', requirePermission('scanner.access'), scannerController.listEvents);
router.post(
  '/scan',
  requirePermission('scanner.checkin'),
  [
    body('event_id').isInt({ min: 1 }).withMessage('Event wajib dipilih.'),
    body('gate_id').isInt({ min: 1 }).withMessage('Gerbang wajib dipilih.'),
  ],
  validateRequest,
  scannerController.scanTicket
);
router.get(
  '/events/:eventId/search',
  requirePermission('scanner.checkin'),
  scannerController.searchManual
);
router.get(
  '/events/:eventId/offline-bundle',
  requirePermission('scanner.access'),
  scannerController.downloadOfflineBundle
);
router.post(
  '/sync',
  requirePermission('scanner.checkin'),
  [body('event_id').isInt({ min: 1 }).withMessage('Event wajib dipilih.')],
  validateRequest,
  scannerController.syncOfflineScans
);

export default router;
