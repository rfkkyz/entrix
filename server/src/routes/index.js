import { Router } from 'express';
import authRoutes from './authRoutes.js';
import publicRoutes from './publicRoutes.js';
import tenantRoutes from './tenantRoutes.js';
import adminRoutes from './adminRoutes.js';
import scannerRoutes from './scannerRoutes.js';
import checkoutRoutes from './checkoutRoutes.js';
import webhookRoutes from './webhookRoutes.js';
import buyerRoutes from './buyerRoutes.js';
import aiRoutes from './aiRoutes.js';
import pbdRoutes from './pbdRoutes.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({
    success: true,
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/public', publicRoutes);
router.use('/tenant', tenantRoutes);
router.use('/admin', adminRoutes);
router.use('/scanner', scannerRoutes);
router.use('/checkout', checkoutRoutes);
router.use('/webhooks', webhookRoutes);
router.use('/buyer', buyerRoutes);
router.use('/ai', aiRoutes);
router.use('/pbd', pbdRoutes);

export default router;
