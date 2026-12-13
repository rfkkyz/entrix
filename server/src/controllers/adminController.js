import * as adminService from '../services/adminService.js';
import { verifyAuditHashChain, detectAuditAnomalies } from '../utils/auditLogger.js';

export async function getSummary(req, res, next) {
  try {
    const data = await adminService.getPlatformDashboardSummary();
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function listTenants(req, res, next) {
  try {
    const tenants = await adminService.listAllTenants();
    return res.json({ success: true, data: tenants });
  } catch (error) {
    return next(error);
  }
}

export async function updateTenantStatus(req, res, next) {
  try {
    const tenant = await adminService.updateTenantStatus(
      req.params.tenantId,
      req.body,
      req.user.id,
      req
    );
    return res.json({
      success: true,
      message: 'Status tenant berhasil diperbarui.',
      data: tenant,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listRbac(req, res, next) {
  try {
    const data = await adminService.listRolesAndPermissions();
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function createRole(req, res, next) {
  try {
    const role = await adminService.createPlatformRole(req.body, req.user.id, req);
    return res.status(201).json({
      success: true,
      message: 'Role staf platform berhasil dibuat.',
      data: role,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listAuditLogs(req, res, next) {
  try {
    const logs = await adminService.listAuditLogs({
      limit: req.query.limit,
      tenantId: req.query.tenantId,
    });
    return res.json({ success: true, data: logs });
  } catch (error) {
    return next(error);
  }
}

export async function verifyAuditLogs(_req, res, next) {
  try {
    const result = await verifyAuditHashChain();
    return res.json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

export async function getAuditAnomalies(_req, res, next) {
  try {
    const result = await detectAuditAnomalies();
    return res.json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}
