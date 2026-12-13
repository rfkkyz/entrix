import { api } from './api';

export async function fetchAdminSummary() {
  const { data } = await api.get('/admin/summary');
  return data.data;
}

export async function fetchAdminTenants() {
  const { data } = await api.get('/admin/tenants');
  return data.data;
}

export async function updateAdminTenantStatus(tenantId, payload) {
  const { data } = await api.patch(`/admin/tenants/${tenantId}`, payload);
  return data.data;
}

export async function fetchAdminRbac() {
  const { data } = await api.get('/admin/rbac');
  return data.data;
}

export async function createAdminRole(payload) {
  const { data } = await api.post('/admin/roles', payload);
  return data.data;
}

export async function fetchAdminAuditLogs(params = {}) {
  const { data } = await api.get('/admin/audit-logs', { params });
  return data.data;
}
