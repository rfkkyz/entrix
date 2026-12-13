import * as tenantService from '../services/tenantService.js';

export async function getSummary(req, res, next) {
  try {
    const data = await tenantService.getTenantDashboardSummary(req.tenant);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const tenant = await tenantService.updateTenantProfile(
      req.tenant,
      req.body,
      req.user.id,
      req
    );
    return res.json({
      success: true,
      message: 'Profil penyelenggara berhasil diperbarui.',
      data: tenant,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listDomains(req, res, next) {
  try {
    const domains = await tenantService.listTenantDomains(req.tenant.id);
    return res.json({ success: true, data: domains });
  } catch (error) {
    return next(error);
  }
}

export async function addDomain(req, res, next) {
  try {
    const domain = await tenantService.addTenantDomain(
      req.tenant,
      req.body,
      req.user.id,
      req
    );
    return res.status(201).json({
      success: true,
      message: 'Domain berhasil ditambahkan.',
      data: domain,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listMembers(req, res, next) {
  try {
    const members = await tenantService.listTenantMembers(req.tenant.id);
    return res.json({ success: true, data: members });
  } catch (error) {
    return next(error);
  }
}

export async function inviteMember(req, res, next) {
  try {
    const member = await tenantService.inviteTenantMember(
      req.tenant,
      req.body,
      req.user.id,
      req
    );
    return res.status(201).json({
      success: true,
      message: 'Anggota tim berhasil ditambahkan.',
      data: member,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateMember(req, res, next) {
  try {
    const member = await tenantService.updateTenantMember(
      req.tenant,
      req.params.membershipId,
      req.body,
      req.user.id,
      req
    );
    return res.json({
      success: true,
      message: 'Data anggota tim diperbarui.',
      data: member,
    });
  } catch (error) {
    return next(error);
  }
}
