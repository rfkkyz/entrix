import { Router } from 'express';
import { body } from 'express-validator';
import * as tenantController from '../controllers/tenantController.js';
import * as kycController from '../controllers/kycController.js';
import * as eventController from '../controllers/eventController.js';
import * as promoController from '../controllers/promoController.js';
import * as gateController from '../controllers/gateController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireTenant } from '../middlewares/resolveTenant.js';
import { requirePermission } from '../middlewares/authorize.js';
import { validateRequest } from '../middlewares/validate.js';
import { uploadImageMiddleware, uploadKycDocMiddleware } from '../middlewares/upload.js';

const router = Router();

// Seluruh endpoint tenant wajib login dan memiliki konteks tenant aktif (subdomain / X-Tenant-Slug)
router.use(authenticate, requireTenant);

router.get('/summary', requirePermission('tenant.dashboard.read'), tenantController.getSummary);

router.patch(
  '/profile',
  requirePermission('tenant.settings.manage'),
  [
    body('name').optional().trim().isLength({ min: 3, max: 150 }).withMessage('Nama minimal 3 karakter.'),
    body('primary_color')
      .optional()
      .matches(/^#[0-9A-Fa-f]{6}$/)
      .withMessage('Format warna harus hex seperti #4F46E5.'),
  ],
  validateRequest,
  tenantController.updateProfile
);

router.get('/domains', requirePermission('tenant.settings.manage'), tenantController.listDomains);
router.post(
  '/domains',
  requirePermission('tenant.settings.manage'),
  [
    body('domain').trim().isLength({ min: 4, max: 255 }).withMessage('Domain tidak valid.'),
    body('type').optional().isIn(['subdomain', 'custom']).withMessage('Tipe domain harus subdomain atau custom.'),
  ],
  validateRequest,
  tenantController.addDomain
);

router.get('/members', requirePermission('tenant.team.read'), tenantController.listMembers);
router.post(
  '/members',
  requirePermission('tenant.team.manage'),
  [
    body('email').isEmail().withMessage('Format email tidak valid.'),
    body('roleCode')
      .isIn(['tenant_owner', 'tenant_admin', 'tenant_finance', 'gate_staff'])
      .withMessage('Role tenant tidak valid.'),
  ],
  validateRequest,
  tenantController.inviteMember
);

router.patch(
  '/members/:membershipId',
  requirePermission('tenant.team.manage'),
  [
    body('roleCode')
      .optional()
      .isIn(['tenant_owner', 'tenant_admin', 'tenant_finance', 'gate_staff'])
      .withMessage('Role tenant tidak valid.'),
    body('status')
      .optional()
      .isIn(['active', 'invited', 'revoked'])
      .withMessage('Status anggota tidak valid.'),
  ],
  validateRequest,
  tenantController.updateMember
);

// KYC Onboarding EO
router.get('/kyc', requirePermission('tenant.settings.manage'), kycController.getTenantKyc);
router.post(
  '/kyc',
  requirePermission('tenant.settings.manage'),
  uploadKycDocMiddleware.fields([
    { name: 'id_card', maxCount: 1 },
    { name: 'npwp_doc', maxCount: 1 },
    { name: 'nib_doc', maxCount: 1 },
  ]),
  [
    body('owner_name').trim().isLength({ min: 2, max: 150 }).withMessage('Nama penanggung jawab wajib diisi.'),
    body('legal_type').optional().isIn(['individual', 'company']).withMessage('Tipe legal harus individual atau company.'),
  ],
  validateRequest,
  kycController.submitTenantKyc
);

// Venue EO
router.get('/venues', requirePermission('tenant.event.manage'), eventController.listVenues);
router.post(
  '/venues',
  requirePermission('tenant.event.manage'),
  [
    body('name').trim().isLength({ min: 2, max: 150 }).withMessage('Nama venue wajib diisi.'),
    body('address').trim().isLength({ min: 3, max: 300 }).withMessage('Alamat venue wajib diisi.'),
    body('city').trim().isLength({ min: 2, max: 100 }).withMessage('Kota wajib diisi.'),
  ],
  validateRequest,
  eventController.createVenue
);

// CRUD Event & Kategori Tiket EO
router.get('/events', requirePermission('tenant.event.manage'), eventController.listTenantEvents);
router.get('/events/:eventId', requirePermission('tenant.event.manage'), eventController.getTenantEvent);
router.post(
  '/events',
  requirePermission('tenant.event.manage'),
  [
    body('title').trim().isLength({ min: 3, max: 200 }).withMessage('Judul event minimal 3 karakter.'),
    body('description').trim().isLength({ min: 10 }).withMessage('Deskripsi event minimal 10 karakter.'),
    body('category')
      .optional()
      .isIn(['concert', 'festival', 'seminar', 'sports', 'exhibition', 'online']),
    body('event_format').optional().isIn(['offline', 'online', 'hybrid']),
  ],
  validateRequest,
  eventController.createTenantEvent
);

router.patch('/events/:eventId', requirePermission('tenant.event.manage'), eventController.updateTenantEvent);

router.post(
  '/events/:eventId/poster',
  requirePermission('tenant.event.manage'),
  uploadImageMiddleware.single('poster'),
  eventController.uploadEventPoster
);

router.post(
  '/events/:eventId/tickets',
  requirePermission('tenant.ticket.manage'),
  [
    body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Nama kategori tiket wajib diisi.'),
    body('quota').isInt({ min: 1 }).withMessage('Kuota minimal 1 tiket.'),
    body('pricing_type').optional().isIn(['free', 'paid', 'pay_what_you_want']),
  ],
  validateRequest,
  eventController.addTicketType
);

router.patch(
  '/events/:eventId/tickets/:ticketTypeId',
  requirePermission('tenant.ticket.manage'),
  eventController.updateTicketType
);

router.post(
  '/events/:eventId/submit-review',
  requirePermission('tenant.event.manage'),
  eventController.submitEventReview
);

// Promo & Pesanan EO
router.get('/promos', requirePermission('tenant.promo.manage'), promoController.listPromos);
router.post(
  '/promos',
  requirePermission('tenant.promo.manage'),
  [
    body('code').trim().isLength({ min: 3, max: 50 }).withMessage('Kode promo minimal 3 karakter.'),
    body('discount_type').isIn(['percent', 'fixed']).withMessage('Tipe diskon harus percent atau fixed.'),
    body('discount_value').isFloat({ min: 1 }).withMessage('Nilai diskon wajib diisi.'),
  ],
  validateRequest,
  promoController.createPromo
);
router.patch('/promos/:promoId', requirePermission('tenant.promo.manage'), promoController.updatePromo);
router.get('/orders', requirePermission('tenant.dashboard.read'), promoController.listOrders);
router.post(
  '/orders/:orderId/confirm',
  requirePermission('tenant.dashboard.read'),
  [body('decision').optional().isIn(['paid', 'cancel']).withMessage('decision harus paid atau cancel.')],
  validateRequest,
  promoController.confirmOrderPayment
);

// Gerbang Check-in, Gate Staff & Live Check-in EO
router.get(
  '/events/:eventId/gates',
  requirePermission('tenant.event.manage'),
  gateController.listEventGates
);
router.post(
  '/events/:eventId/gates',
  requirePermission('tenant.event.manage'),
  [body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Nama gerbang wajib diisi.')],
  validateRequest,
  gateController.createGate
);
router.patch(
  '/gates/:gateId',
  requirePermission('tenant.event.manage'),
  gateController.updateGate
);
router.post(
  '/events/:eventId/gate-invites',
  requirePermission('tenant.event.manage'),
  [body('staff_name').trim().isLength({ min: 2, max: 120 }).withMessage('Nama petugas wajib diisi.')],
  validateRequest,
  gateController.inviteGateStaff
);
router.post(
  '/gate-assignments/:assignmentId/revoke',
  requirePermission('tenant.event.manage'),
  gateController.revokeAssignment
);
router.get(
  '/events/:eventId/checkin-live',
  requirePermission('tenant.dashboard.read'),
  gateController.getLiveCheckInStats
);

export default router;
