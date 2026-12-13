import * as kycService from '../services/kycService.js';

export async function getTenantKyc(req, res, next) {
  try {
    const data = await kycService.getTenantKyc(req.tenant);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function submitTenantKyc(req, res, next) {
  try {
    const kyc = await kycService.submitTenantKyc(
      req.tenant,
      req.body,
      req.files,
      req.user.id,
      req
    );
    return res.status(201).json({
      success: true,
      message: 'Dokumen KYC berhasil dikirim dan menunggu verifikasi tim Finance.',
      data: kyc,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listAdminKyc(req, res, next) {
  try {
    const items = await kycService.listAdminKycQueue({ status: req.query.status });
    return res.json({ success: true, data: items });
  } catch (error) {
    return next(error);
  }
}

export async function reviewAdminKyc(req, res, next) {
  try {
    const updated = await kycService.reviewAdminKyc(
      req.params.kycId,
      req.body,
      req.user.id,
      req
    );
    return res.json({
      success: true,
      message: 'Status KYC berhasil diperbarui.',
      data: updated,
    });
  } catch (error) {
    return next(error);
  }
}
