import { api } from './api';

// =========================================================================
// KATALOG PUBLIK
// =========================================================================

export async function fetchPublicEvents(params = {}) {
  const { data } = await api.get('/public/events', { params });
  return data.data;
}

export async function fetchPublicEventBySlug(slug) {
  const { data } = await api.get(`/public/events/${slug}`);
  return data.data;
}

// =========================================================================
// TENANT (EO) — KYC, VENUE, EVENT, TIKET
// =========================================================================

function tenantHeaders(slug) {
  return slug ? { 'X-Tenant-Slug': slug } : {};
}

export async function fetchTenantKyc(slug) {
  const { data } = await api.get('/tenant/kyc', { headers: tenantHeaders(slug) });
  return data.data;
}

export async function submitTenantKyc(slug, formData) {
  const { data } = await api.post('/tenant/kyc', formData, {
    headers: {
      ...tenantHeaders(slug),
      'Content-Type': 'multipart/form-data',
    },
  });
  return data.data;
}

export async function fetchTenantVenues(slug) {
  const { data } = await api.get('/tenant/venues', { headers: tenantHeaders(slug) });
  return data.data;
}

export async function createTenantVenue(slug, payload) {
  const { data } = await api.post('/tenant/venues', payload, { headers: tenantHeaders(slug) });
  return data.data;
}

export async function fetchTenantEvents(slug, params = {}) {
  const { data } = await api.get('/tenant/events', {
    params,
    headers: tenantHeaders(slug),
  });
  return data.data;
}

export async function fetchTenantEventById(slug, eventId) {
  const { data } = await api.get(`/tenant/events/${eventId}`, {
    headers: tenantHeaders(slug),
  });
  return data.data;
}

export async function createTenantEvent(slug, payload) {
  const { data } = await api.post('/tenant/events', payload, {
    headers: tenantHeaders(slug),
  });
  return data.data;
}

export async function updateTenantEvent(slug, eventId, payload) {
  const { data } = await api.patch(`/tenant/events/${eventId}`, payload, {
    headers: tenantHeaders(slug),
  });
  return data.data;
}

export async function uploadTenantEventPoster(slug, eventId, file) {
  const formData = new FormData();
  formData.append('poster', file);
  const { data } = await api.post(`/tenant/events/${eventId}/poster`, formData, {
    headers: {
      ...tenantHeaders(slug),
      'Content-Type': 'multipart/form-data',
    },
  });
  return data.data;
}

export async function addTenantTicketType(slug, eventId, payload) {
  const { data } = await api.post(`/tenant/events/${eventId}/tickets`, payload, {
    headers: tenantHeaders(slug),
  });
  return data.data;
}

export async function updateTenantTicketType(slug, eventId, ticketTypeId, payload) {
  const { data } = await api.patch(
    `/tenant/events/${eventId}/tickets/${ticketTypeId}`,
    payload,
    { headers: tenantHeaders(slug) }
  );
  return data.data;
}

export async function submitTenantEventReview(slug, eventId) {
  const { data } = await api.post(
    `/tenant/events/${eventId}/submit-review`,
    {},
    { headers: tenantHeaders(slug) }
  );
  return data.data;
}

// =========================================================================
// ADMIN PLATFORM — VERIFIKASI KYC & MODERASI EVENT
// =========================================================================

export async function fetchAdminKycQueue(status = '') {
  const { data } = await api.get('/admin/kyc', {
    params: status ? { status } : {},
  });
  return data.data;
}

export async function reviewAdminKyc(kycId, payload) {
  const { data } = await api.patch(`/admin/kyc/${kycId}/review`, payload);
  return data.data;
}

export async function fetchAdminEventsQueue(status = '') {
  const { data } = await api.get('/admin/events', {
    params: status ? { status } : {},
  });
  return data.data;
}

export async function moderateAdminEvent(eventId, payload) {
  const { data } = await api.patch(`/admin/events/${eventId}/moderate`, payload);
  return data.data;
}
