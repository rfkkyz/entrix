import * as promoService from '../services/promoService.js';
import * as checkoutService from '../services/checkoutService.js';

export async function listPromos(req, res, next) {
  try {
    const promos = await promoService.listTenantPromos();
    return res.json({ success: true, data: promos });
  } catch (error) {
    return next(error);
  }
}

export async function createPromo(req, res, next) {
  try {
    const promo = await promoService.createTenantPromo(
      req.tenant,
      req.body,
      req.user.id,
      req
    );
    return res.status(201).json({
      success: true,
      message: 'Kode promo berhasil dibuat.',
      data: promo,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updatePromo(req, res, next) {
  try {
    const promo = await promoService.updateTenantPromo(
      req.tenant,
      req.params.promoId,
      req.body,
      req.user.id,
      req
    );
    return res.json({
      success: true,
      message: 'Kode promo berhasil diperbarui.',
      data: promo,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listOrders(req, res, next) {
  try {
    const orders = await checkoutService.listTenantOrders();
    return res.json({ success: true, data: orders });
  } catch (error) {
    return next(error);
  }
}

export async function confirmOrderPayment(req, res, next) {
  try {
    const result = await checkoutService.confirmOrderPaymentByTenant({
      orderId: Number(req.params.orderId),
      tenantId: req.tenant.id,
      actorUserId: req.user.id,
      decision: req.body.decision || 'paid',
      req,
    });
    return res.json({
      success: true,
      message:
        req.body.decision === 'cancel'
          ? 'Pesanan dibatalkan dan stok dikembalikan.'
          : 'Pembayaran dikonfirmasi lunas. E-Tiket & struk pembayaran telah diterbitkan.',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}
