import { api } from './api';

export async function fetchPublicTenants() {
  const { data } = await api.get('/public/tenants');
  return data.data;
}

export async function fetchPublicTenantStorefront(slug) {
  const { data } = await api.get(`/public/tenants/${slug}`);
  return data.data;
}

export async function fetchTenantSummary(tenantSlug) {
  const { data } = await api.get('/tenant/summary', {
    headers: tenantSlug ? { 'X-Tenant-Slug': tenantSlug } : {},
  });
  return data.data;
}

export async function updateTenantProfile(tenantSlug, payload) {
  const { data } = await api.patch('/tenant/profile', payload, {
    headers: tenantSlug ? { 'X-Tenant-Slug': tenantSlug } : {},
  });
  return data.data;
}

export async function fetchTenantDomains(tenantSlug) {
  const { data } = await api.get('/tenant/domains', {
    headers: tenantSlug ? { 'X-Tenant-Slug': tenantSlug } : {},
  });
  return data.data;
}

export async function addTenantDomain(tenantSlug, payload) {
  const { data } = await api.post('/tenant/domains', payload, {
    headers: tenantSlug ? { 'X-Tenant-Slug': tenantSlug } : {},
  });
  return data.data;
}

export async function fetchTenantMembers(tenantSlug) {
  const { data } = await api.get('/tenant/members', {
    headers: tenantSlug ? { 'X-Tenant-Slug': tenantSlug } : {},
  });
  return data.data;
}

export async function inviteTenantMember(tenantSlug, payload) {
  const { data } = await api.post('/tenant/members', payload, {
    headers: tenantSlug ? { 'X-Tenant-Slug': tenantSlug } : {},
  });
  return data.data;
}

export async function updateTenantMember(tenantSlug, membershipId, payload) {
  const { data } = await api.patch(`/tenant/members/${membershipId}`, payload, {
    headers: tenantSlug ? { 'X-Tenant-Slug': tenantSlug } : {},
  });
  return data.data;
}

export async function fetchScannerStatus(tenantSlug) {
  const { data } = await api.get('/scanner/status', {
    headers: tenantSlug ? { 'X-Tenant-Slug': tenantSlug } : {},
  });
  return data.data;
}
