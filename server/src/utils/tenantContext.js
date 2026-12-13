import { AsyncLocalStorage } from 'node:async_hooks';

// Menyimpan konteks tenant aktif per request agar tidak bercampur antar user/request
const tenantStorage = new AsyncLocalStorage();

export class TenantIsolationError extends Error {
  constructor(message = 'Akses lintas-tenant ditolak') {
    super(message);
    this.name = 'TenantIsolationError';
    this.statusCode = 403;
  }
}

/**
 * Menjalankan fungsi/middleware di dalam konteks tenant tertentu.
 */
export function runWithTenantContext(context, callback) {
  return tenantStorage.run(context, callback);
}

/**
 * Mengambil konteks tenant pada request yang sedang berjalan.
 */
export function getTenantContext() {
  return tenantStorage.getStore() || null;
}

/**
 * Helper Sequelize untuk memaksa filter WHERE tenant_id = ? secara otomatis
 * pada semua model milik tenant, sehingga developer tidak bisa lupa menyaringnya.
 *
 * Cara bypass resmi hanya untuk panel Super Admin / proses sistem terotorisasi:
 * kirim opsi `{ allowCrossTenant: true }` atau jalankan di dalam konteks `allowCrossTenant: true`.
 */
export function registerTenantScope(Model) {
  // Scope manual yang tetap tersedia untuk kejelasan query
  Model.addScope('forTenant', (tenantId) => ({
    where: { tenant_id: tenantId },
  }));

  function resolveEffectiveTenantId(options = {}) {
    const store = getTenantContext();

    // Bypass eksplisit hanya diperbolehkan jika diizinkan oleh opsi dan konteks
    if (options.allowCrossTenant === true) {
      return { bypass: true, tenantId: null };
    }

    const activeTenantId = options.tenantId || store?.tenantId || null;

    if (!activeTenantId) {
      if (store?.allowCrossTenant === true) {
        return { bypass: true, tenantId: null };
      }
      throw new TenantIsolationError(
        `Query pada model ${Model.name} wajib berada di dalam konteks tenant_id.`
      );
    }

    return { bypass: false, tenantId: activeTenantId };
  }

  function enforceWhereClause(options) {
    const { bypass, tenantId } = resolveEffectiveTenantId(options);
    if (bypass) return;

    options.where = options.where || {};

    // Cegah manipulasi query untuk membaca tenant lain
    if (
      options.where.tenant_id !== undefined &&
      Number(options.where.tenant_id) !== Number(tenantId)
    ) {
      throw new TenantIsolationError(
        `Percobaan akses data tenant_id=${options.where.tenant_id} dari konteks tenant_id=${tenantId} ditolak.`
      );
    }

    options.where.tenant_id = tenantId;
  }

  Model.addHook('beforeFind', (options) => {
    enforceWhereClause(options);
  });

  Model.addHook('beforeCount', (options) => {
    enforceWhereClause(options);
  });

  Model.addHook('beforeUpdate', (instance, options) => {
    const { bypass, tenantId } = resolveEffectiveTenantId(options);
    if (bypass) return;

    if (instance.tenant_id && Number(instance.tenant_id) !== Number(tenantId)) {
      throw new TenantIsolationError(
        `Tidak boleh mengubah data milik tenant_id=${instance.tenant_id} dari konteks tenant_id=${tenantId}.`
      );
    }
    enforceWhereClause(options);
  });

  Model.addHook('beforeBulkUpdate', (options) => {
    enforceWhereClause(options);
  });

  Model.addHook('beforeDestroy', (instance, options) => {
    const { bypass, tenantId } = resolveEffectiveTenantId(options);
    if (bypass) return;

    if (instance.tenant_id && Number(instance.tenant_id) !== Number(tenantId)) {
      throw new TenantIsolationError(
        `Tidak boleh menghapus data milik tenant_id=${instance.tenant_id} dari konteks tenant_id=${tenantId}.`
      );
    }
    enforceWhereClause(options);
  });

  Model.addHook('beforeBulkDestroy', (options) => {
    enforceWhereClause(options);
  });

  Model.addHook('beforeValidate', (instance, options) => {
    const { bypass, tenantId } = resolveEffectiveTenantId(options);
    if (bypass) return;

    if (instance.tenant_id && Number(instance.tenant_id) !== Number(tenantId)) {
      throw new TenantIsolationError(
        `Tidak boleh membuat/mengubah data milik tenant_id=${instance.tenant_id} dari konteks tenant_id=${tenantId}.`
      );
    }

    if (!instance.tenant_id) {
      instance.tenant_id = tenantId;
    }
  });

  Model.addHook('beforeBulkCreate', (instances, options) => {
    const { bypass, tenantId } = resolveEffectiveTenantId(options);
    if (bypass) return;

    for (const instance of instances) {
      if (instance.tenant_id && Number(instance.tenant_id) !== Number(tenantId)) {
        throw new TenantIsolationError(
          `Bulk create lintas-tenant ditolak (${instance.tenant_id} != ${tenantId}).`
        );
      }
      if (!instance.tenant_id) {
        instance.tenant_id = tenantId;
      }
    }
  });
}
