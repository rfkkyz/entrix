import { api } from './api';

export async function quoteCheckoutRequest(payload) {
  const { data } = await api.post('/checkout/quote', payload);
  return data.data;
}

export async function createOrderRequest(payload) {
  const { data } = await api.post('/checkout/orders', payload);
  return data.data;
}

export async function fetchOrderDetail(orderNumber, accessToken = null) {
  const { data } = await api.get(`/checkout/orders/${orderNumber}`, {
    params: accessToken ? { token: accessToken } : {},
  });
  return data.data;
}

export async function lookupGuestOrderRequest(payload) {
  const { data } = await api.post('/checkout/lookup', payload);
  return data.data;
}

export async function simulateSandboxPayRequest(orderNumber, { action = 'paid', accessToken = null } = {}) {
  const { data } = await api.post(`/checkout/orders/${orderNumber}/simulate-pay`, {
    action,
    access_token: accessToken,
  });
  return data.data;
}

export async function fetchMyTicketsAndOrders() {
  const { data } = await api.get('/buyer/my-tickets');
  return data.data;
}

export function getTicketPdfDownloadUrl(ticketCode, accessToken = null) {
  const base = `/api/v1/buyer/tickets/${ticketCode}/pdf`;
  return accessToken ? `${base}?token=${encodeURIComponent(accessToken)}` : base;
}

// =========================================================================
// EO PROMOS & ORDERS
// =========================================================================

function tenantHeaders(slug) {
  return slug ? { 'X-Tenant-Slug': slug } : {};
}

export async function fetchTenantPromos(slug) {
  const { data } = await api.get('/tenant/promos', { headers: tenantHeaders(slug) });
  return data.data;
}

export async function createTenantPromo(slug, payload) {
  const { data } = await api.post('/tenant/promos', payload, { headers: tenantHeaders(slug) });
  return data.data;
}

export async function updateTenantPromo(slug, promoId, payload) {
  const { data } = await api.patch(`/tenant/promos/${promoId}`, payload, {
    headers: tenantHeaders(slug),
  });
  return data.data;
}

export async function fetchTenantOrders(slug) {
  const { data } = await api.get('/tenant/orders', { headers: tenantHeaders(slug) });
  return data.data;
}

export async function confirmTenantOrder(slug, orderId, decision = 'paid') {
  const { data } = await api.post(
    `/tenant/orders/${orderId}/confirm`,
    { decision },
    { headers: tenantHeaders(slug) }
  );
  return data;
}
