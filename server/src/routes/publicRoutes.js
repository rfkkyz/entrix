import { Router } from 'express';
import * as publicController from '../controllers/publicController.js';

const router = Router();

router.get('/config', publicController.getPublicConfig);
router.get('/tenants', publicController.listTenants);
router.get('/tenants/:tenantSlug', publicController.getTenantStorefront);
router.get('/events', publicController.listEvents);
router.get('/events/:slug', publicController.getEventDetail);

export default router;
