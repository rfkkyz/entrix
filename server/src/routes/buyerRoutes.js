import { Router } from 'express';
import * as checkoutController from '../controllers/checkoutController.js';
import { authenticate, optionalAuthenticate } from '../middlewares/authenticate.js';

const router = Router();

router.get('/my-tickets', authenticate, checkoutController.getMyTickets);
router.get('/tickets/:ticketCode/pdf', optionalAuthenticate, checkoutController.downloadTicketPdf);
router.get('/tickets/:ticketCode/dynamic-qr', optionalAuthenticate, checkoutController.getTicketDynamicQr);

export default router;
