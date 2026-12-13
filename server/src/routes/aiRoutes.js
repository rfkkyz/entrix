import { Router } from 'express';
import { body } from 'express-validator';
import { optionalAuthenticate, authenticate } from '../middlewares/authenticate.js';
import { requirePermission } from '../middlewares/authorize.js';
import { validateRequest } from '../middlewares/validate.js';
import * as aiService from '../services/aiService.js';

const router = Router();

router.post(
  '/chat',
  optionalAuthenticate,
  [
    body('prompt').trim().isLength({ min: 2, max: 1000 }).withMessage('Prompt wajib diisi (2-1000 karakter).'),
    body('mode').optional().isIn(['qa', 'text_to_sql', 'semantic', 'summary']).withMessage('Mode AI tidak valid.'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const data = await aiService.runAiAssistant({
        prompt: req.body.prompt,
        mode: req.body.mode || 'qa',
        tool: req.body.tool || 'search_events',
        user: req.user || null,
        tenantId: req.tenant?.id || null,
        req,
      });
      return res.json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  }
);

router.patch(
  '/logs/:logId/review',
  authenticate,
  requirePermission('platform.event.moderate'),
  [body('decision').isIn(['approve', 'reject']).withMessage('Keputusan harus approve atau reject.')],
  validateRequest,
  async (req, res, next) => {
    try {
      const data = await aiService.approveAiDraft(req.params.logId, req.user.id, req.body.decision);
      return res.json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  }
);

export default router;
