import { runWithTenantContext } from '../utils/tenantContext.js';

/**
 * Middleware RBAC berbasis permission.
 * - Jika permission diawali `platform.`, cek role platform (tenant_id = null).
 * - Jika diawali `tenant.` atau `scanner.`, wajib punya req.tenant dan membership pada tenant tersebut.
 * - Jika diawali `buyer.`, cek role buyer.
 */
export function requirePermission(permissionCode) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Autentikasi diperlukan.',
      });
    }

    if (permissionCode.startsWith('platform.')) {
      if (!req.user.hasPlatformPermission(permissionCode)) {
        return res.status(403).json({
          success: false,
          message: `Anda tidak memiliki izin platform (${permissionCode}).`,
        });
      }
      // Panel Super Admin / Staf Platform diizinkan membaca lintas tenant
      return runWithTenantContext(
        { tenantId: null, tenantSlug: null, allowCrossTenant: true },
        next
      );
    }

    if (permissionCode.startsWith('tenant.') || permissionCode.startsWith('scanner.')) {
      if (!req.tenant) {
        return res.status(400).json({
          success: false,
          message: 'Konteks tenant wajib ditentukan untuk mengakses endpoint ini.',
        });
      }

      if (!req.user.hasTenantPermission(permissionCode, req.tenant.id)) {
        return res.status(403).json({
          success: false,
          message: `Anda tidak memiliki izin '${permissionCode}' pada penyelenggara '${req.tenant.name}'.`,
        });
      }
      return next();
    }

    if (permissionCode.startsWith('buyer.')) {
      if (!req.user.hasBuyerPermission(permissionCode)) {
        return res.status(403).json({
          success: false,
          message: `Izin pembeli '${permissionCode}' diperlukan.`,
        });
      }
      return next();
    }

    return res.status(403).json({
      success: false,
      message: 'Akses ditolak.',
    });
  };
}
