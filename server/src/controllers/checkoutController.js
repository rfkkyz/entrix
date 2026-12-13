import * as checkoutService from '../services/checkoutService.js';
import * as checkInService from '../services/checkInService.js';
import { getPaymentAdapter } from '../services/paymentGateway/index.js';
import { generateTicketPdfBuffer } from '../services/pdfTicketService.js';

export async function quoteCheckout(req, res, next) {
  try {
    const data = await checkoutService.quoteCheckout({
      eventSlug: req.body.event_slug,
      items: req.body.items,
      promoCode: req.body.promo_code,
      userId: req.user?.id || null,
    });
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function createOrder(req, res, next) {
  try {
    const data = await checkoutService.createCheckoutOrder({
      eventSlug: req.body.event_slug,
      items: req.body.items,
      promoCode: req.body.promo_code,
      buyer: req.body.buyer,
      paymentMethod: req.body.payment_method || 'qris',
      userId: req.user?.id || null,
      req,
    });
    return res.status(201).json({
      success: true,
      message:
        data.order.status === 'paid'
          ? 'Pesanan gratis berhasil diproses dan e-tiket telah diterbitkan!'
          : 'Pesanan berhasil dibuat. Selesaikan pembayaran sebelum batas waktu berakhir.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getOrder(req, res, next) {
  try {
    const accessToken = req.query.token || req.headers['x-order-token'] || null;
    const data = await checkoutService.getOrderDetailForBuyer({
      orderNumber: req.params.orderNumber,
      userId: req.user?.id || null,
      accessToken,
    });
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function lookupGuestOrder(req, res, next) {
  try {
    const data = await checkoutService.lookupGuestOrder({
      orderNumber: req.body.order_number,
      email: req.body.email,
    });
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function simulateSandboxPayment(req, res, next) {
  try {
    const accessToken = req.body.access_token || req.query.token || req.headers['x-order-token'] || null;
    const action = req.body.action === 'fail' ? 'failed' : 'paid';

    // Verifikasi kepemilikan sebelum simulasi bayar
    const order = await checkoutService.getOrderDetailForBuyer({
      orderNumber: req.params.orderNumber,
      userId: req.user?.id || null,
      accessToken,
    });

    const result = await checkoutService.processPaymentWebhook({
      provider: 'sandbox',
      orderNumber: order.order_number,
      externalReference: `SBX-SIM-${order.order_number}`,
      idempotencyKey: `sim-${action}-${order.order_number}`,
      paymentStatus: action,
      rawPayload: { simulated: true, action, timestamp: new Date().toISOString() },
      req,
    });

    return res.json({
      success: true,
      message:
        action === 'paid'
          ? 'Simulasi pembayaran berhasil! E-tiket telah diterbitkan.'
          : 'Simulasi pembayaran dibatalkan dan stok dikembalikan.',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handlePaymentWebhook(req, res, next) {
  try {
    const provider = req.params.provider || 'sandbox';
    const adapter = getPaymentAdapter(provider);

    if (!adapter.verifyWebhookSignature(req)) {
      return res.status(401).json({
        success: false,
        message: 'Signature webhook pembayaran tidak valid.',
      });
    }

    const body = req.body || {};
    const orderNumber = body.order_number || body.order_id || body.external_id;
    const rawStatus = String(body.status || body.transaction_status || '').toLowerCase();

    let paymentStatus = 'failed';
    if (['paid', 'settlement', 'capture', 'succeeded'].includes(rawStatus)) {
      paymentStatus = 'paid';
    } else if (['expire', 'expired'].includes(rawStatus)) {
      paymentStatus = 'expired';
    }

    const idempotencyKey =
      body.idempotency_key ||
      req.headers['x-idempotency-key'] ||
      `${provider}-${orderNumber}-${paymentStatus}`;

    const result = await checkoutService.processPaymentWebhook({
      provider,
      orderNumber,
      externalReference: body.external_reference || body.transaction_id || null,
      idempotencyKey,
      paymentStatus,
      rawPayload: body,
      req,
    });

    return res.json({
      success: true,
      alreadyProcessed: result.alreadyProcessed,
      orderNumber: result.order.order_number,
      status: result.order.status,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getMyTickets(req, res, next) {
  try {
    const data = await checkoutService.listMyOrdersAndTickets(req.user.id);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function downloadTicketPdf(req, res, next) {
  try {
    const accessToken = req.query.token || req.headers['x-order-token'] || null;
    const ticket = await checkoutService.getTicketForPdfDownload({
      ticketCode: req.params.ticketCode,
      userId: req.user?.id || null,
      accessToken,
    });

    const pdfBuffer = await generateTicketPdfBuffer({
      ticket,
      event: ticket.event,
      ticketType: ticket.ticketType,
      order: ticket.order,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="ETiket-${ticket.ticket_code}.pdf"`
    );
    return res.send(pdfBuffer);
  } catch (error) {
    return next(error);
  }
}

export async function getTicketDynamicQr(req, res, next) {
  try {
    const accessToken = req.query.token || req.headers['x-order-token'] || null;
    const data = await checkInService.getDynamicQrForOwner({
      ticketCode: req.params.ticketCode,
      userId: req.user?.id || null,
      accessToken,
    });
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}
