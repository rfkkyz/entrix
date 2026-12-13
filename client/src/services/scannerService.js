import { api } from './api';

function tenantHeaders(slug) {
  return slug ? { 'X-Tenant-Slug': slug } : {};
}

// Buyer Dynamic QR
export async function fetchTicketDynamicQr(ticketCode, accessToken = null) {
  const { data } = await api.get(`/buyer/tickets/${ticketCode}/dynamic-qr`, {
    params: accessToken ? { token: accessToken } : {},
  });
  return data.data;
}

// Gate Staff Invite & Scanner PWA
export async function acceptGateInviteRequest(payload) {
  const { data } = await api.post('/scanner/invite/accept', payload);
  return data.data;
}

export async function fetchScannerEvents(slug) {
  const { data } = await api.get('/scanner/events', { headers: tenantHeaders(slug) });
  return data.data;
}

export async function scanTicketRequest(slug, payload) {
  const { data } = await api.post('/scanner/scan', payload, { headers: tenantHeaders(slug) });
  return data.data;
}

export async function searchScannerManual(slug, eventId, q) {
  const { data } = await api.get(`/scanner/events/${eventId}/search`, {
    params: { q },
    headers: tenantHeaders(slug),
  });
  return data.data;
}

export async function downloadOfflineBundle(slug, eventId) {
  const { data } = await api.get(`/scanner/events/${eventId}/offline-bundle`, {
    headers: tenantHeaders(slug),
  });
  return data.data;
}

export async function syncOfflineScansRequest(slug, payload) {
  const { data } = await api.post('/scanner/sync', payload, { headers: tenantHeaders(slug) });
  return data.data;
}

// EO Gates, Gate Staff Invites & Live Check-in
export async function fetchEventGates(slug, eventId) {
  const { data } = await api.get(`/tenant/events/${eventId}/gates`, {
    headers: tenantHeaders(slug),
  });
  return data.data;
}

export async function createEventGate(slug, eventId, payload) {
  const { data } = await api.post(`/tenant/events/${eventId}/gates`, payload, {
    headers: tenantHeaders(slug),
  });
  return data.data;
}

export async function updateEventGate(slug, gateId, payload) {
  const { data } = await api.patch(`/tenant/gates/${gateId}`, payload, {
    headers: tenantHeaders(slug),
  });
  return data.data;
}

export async function inviteGateStaff(slug, eventId, payload) {
  const { data } = await api.post(`/tenant/events/${eventId}/gate-invites`, payload, {
    headers: tenantHeaders(slug),
  });
  return data.data;
}

export async function revokeGateAssignment(slug, assignmentId) {
  const { data } = await api.post(
    `/tenant/gate-assignments/${assignmentId}/revoke`,
    {},
    { headers: tenantHeaders(slug) }
  );
  return data.data;
}

export async function fetchLiveCheckInStats(slug, eventId) {
  const { data } = await api.get(`/tenant/events/${eventId}/checkin-live`, {
    headers: tenantHeaders(slug),
  });
  return data.data;
}
