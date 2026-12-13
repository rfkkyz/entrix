import { Router } from 'express';
import { body } from 'express-validator';
import * as adminController from '../controllers/adminController.js';
import * as kycController from '../controllers/kycController.js';
import * as eventController from '../controllers/eventController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requirePermission } from '../middlewares/authorize.js';
import { validateRequest } from '../middlewares/validate.js';

const router = Router();

router.use(authenticate);

router.get('/summary', requirePermission('platform.dashboard.read'), adminController.getSummary);
router.get('/tenants', requirePermission('platform.tenant.read'), adminController.listTenants);
router.patch(
  '/tenants/:tenantId',
  requirePermission('platform.tenant.manage'),
  [
    body('status').optional().isIn(['pending_kyc', 'active', 'suspended']).withMessage('Status tenant tidak valid.'),
    body('kyc_status').optional().isIn(['unsubmitted', 'pending', 'verified', 'rejected']).withMessage('Status KYC tidak valid.'),
  ],
  validateRequest,
  adminController.updateTenantStatus
);

// Antrian Verifikasi KYC oleh Tim Finance Platform
router.get('/kyc', requirePermission('platform.kyc.verify'), kycController.listAdminKyc);
router.patch(
  '/kyc/:kycId/review',
  requirePermission('platform.kyc.verify'),
  [
    body('decision').isIn(['verified', 'rejected']).withMessage('Keputusan harus verified atau rejected.'),
  ],
  validateRequest,
  kycController.reviewAdminKyc
);

// Antrian Moderasi Event oleh Moderator Event Platform
router.get('/events', requirePermission('platform.event.moderate'), eventController.listAdminEvents);
router.patch(
  '/events/:eventId/moderate',
  requirePermission('platform.event.moderate'),
  [
    body('decision').isIn(['approve', 'reject']).withMessage('Keputusan harus approve atau reject.'),
  ],
  validateRequest,
  eventController.moderateAdminEvent
);

router.get('/rbac', requirePermission('platform.role.manage'), adminController.listRbac);
router.post(
  '/roles',
  requirePermission('platform.role.manage'),
  [
    body('code').trim().isLength({ min: 3, max: 60 }).withMessage('Kode role minimal 3 karakter.'),
    body('name').trim().isLength({ min: 3, max: 100 }).withMessage('Nama role minimal 3 karakter.'),
    body('permissionCodes').optional().isArray().withMessage('permissionCodes harus berupa array.'),
  ],
  validateRequest,
  adminController.createRole
);

router.get('/audit-logs', requirePermission('platform.audit.read'), adminController.listAuditLogs);
router.get('/audit-logs/verify', requirePermission('platform.audit.read'), adminController.verifyAuditLogs);
router.get('/audit-logs/anomalies', requirePermission('platform.audit.read'), adminController.getAuditAnomalies);

export default router;
