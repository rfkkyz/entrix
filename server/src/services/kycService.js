import path from 'node:path';
import { sequelize, Tenant, TenantKyc, User } from '../models/index.js';
import { saveFileBuffer } from './storageService.js';
import { maskIdNumber } from '../utils/pricing.js';
import { recordAuditLog } from '../utils/auditLogger.js';

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function getExtension(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ext) return ext;
  if (file.mimetype === 'application/pdf') return '.pdf';
  if (file.mimetype === 'image/png') return '.png';
  if (file.mimetype === 'image/webp') return '.webp';
  return '.jpg';
}

export async function getTenantKyc(tenant) {
  // Terfilter otomatis tenant_id lewat hook registerTenantScope
  const kyc = await TenantKyc.findOne();
  return {
    kycStatus: tenant.kyc_status,
    tenantStatus: tenant.status,
    kyc,
  };
}

export async function submitTenantKyc(tenant, payload, files, actorUserId, req) {
  const existing = await TenantKyc.findOne();
  const idCardFile = files?.id_card?.[0];
  const npwpFile = files?.npwp_doc?.[0];
  const nibFile = files?.nib_doc?.[0];

  if (!idCardFile && !existing?.id_card_url) {
    throw createHttpError(400, 'Foto KTP / identitas penanggung jawab wajib diunggah.');
  }

  const [idCardUrl, npwpUrl, nibUrl] = await Promise.all([
    idCardFile
      ? saveFileBuffer({
          buffer: idCardFile.buffer,
          folder: 'kyc',
          extension: getExtension(idCardFile),
          contentType: idCardFile.mimetype,
        })
      : Promise.resolve(existing.id_card_url),
    npwpFile
      ? saveFileBuffer({
          buffer: npwpFile.buffer,
          folder: 'kyc',
          extension: getExtension(npwpFile),
          contentType: npwpFile.mimetype,
        })
      : Promise.resolve(existing?.npwp_url || null),
    nibFile
      ? saveFileBuffer({
          buffer: nibFile.buffer,
          folder: 'kyc',
          extension: getExtension(nibFile),
          contentType: nibFile.mimetype,
        })
      : Promise.resolve(existing?.nib_or_deed_url || null),
  ]);

  const maskedId = payload.id_number
    ? maskIdNumber(payload.id_number)
    : existing?.id_number_masked || '******';

  const savedKyc = await sequelize.transaction(async (t) => {
    let record;
    const fields = {
      legal_type: payload.legal_type || existing?.legal_type || 'individual',
      owner_name: payload.owner_name.trim(),
      id_number_masked: maskedId,
      id_card_url: idCardUrl,
      npwp_number: payload.npwp_number?.trim() || existing?.npwp_number || null,
      npwp_url: npwpUrl,
      nib_or_deed_url: nibUrl,
      status: 'pending',
      rejection_reason: null,
      reviewed_by: null,
      reviewed_at: null,
    };

    if (existing) {
      record = await existing.update(fields, { transaction: t });
    } else {
      record = await TenantKyc.create(fields, { transaction: t });
    }

    await tenant.update({ kyc_status: 'pending' }, { transaction: t });
    return record;
  });

  await recordAuditLog({
    actorUserId,
    tenantId: tenant.id,
    action: 'tenant.kyc_submitted',
    targetType: 'TenantKyc',
    targetId: savedKyc.id,
    metadata: { legal_type: savedKyc.legal_type },
    req,
  });

  return savedKyc;
}

export async function listAdminKycQueue({ status } = {}) {
  const where = {};
  if (status) {
    where.status = status;
  }

  return TenantKyc.findAll({
    where,
    allowCrossTenant: true,
    include: [
      {
        model: Tenant,
        as: 'tenant',
        attributes: ['id', 'name', 'slug', 'city', 'status', 'kyc_status'],
      },
      {
        model: User,
        as: 'reviewer',
        attributes: ['id', 'name', 'email'],
      },
    ],
    order: [['updated_at', 'DESC']],
  });
}

export async function reviewAdminKyc(kycId, { decision, rejection_reason }, reviewerUserId, req) {
  if (!['verified', 'rejected'].includes(decision)) {
    throw createHttpError(400, 'Keputusan KYC harus verified atau rejected.');
  }
  if (decision === 'rejected' && !rejection_reason?.trim()) {
    throw createHttpError(400, 'Alasan penolakan wajib diisi jika KYC ditolak.');
  }

  const kyc = await TenantKyc.findByPk(kycId, {
    allowCrossTenant: true,
    include: [{ model: Tenant, as: 'tenant' }],
  });
  if (!kyc) {
    throw createHttpError(404, 'Data pengajuan KYC tidak ditemukan.');
  }

  await sequelize.transaction(async (t) => {
    await kyc.update(
      {
        status: decision,
        rejection_reason: decision === 'rejected' ? rejection_reason.trim() : null,
        reviewed_by: reviewerUserId,
        reviewed_at: new Date(),
      },
      { transaction: t, allowCrossTenant: true }
    );

    const tenantUpdates = { kyc_status: decision };
    if (decision === 'verified' && kyc.tenant?.status === 'pending_kyc') {
      tenantUpdates.status = 'active';
    }

    await Tenant.update(tenantUpdates, {
      where: { id: kyc.tenant_id },
      transaction: t,
    });
  });

  await recordAuditLog({
    actorUserId: reviewerUserId,
    tenantId: kyc.tenant_id,
    action: decision === 'verified' ? 'admin.kyc_verified' : 'admin.kyc_rejected',
    targetType: 'TenantKyc',
    targetId: kyc.id,
    metadata: { decision, rejection_reason: rejection_reason || null },
    req,
  });

  return TenantKyc.findByPk(kyc.id, {
    allowCrossTenant: true,
    include: [{ model: Tenant, as: 'tenant' }],
  });
}
