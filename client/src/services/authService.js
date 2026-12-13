import { api } from './api';

export async function fetchPublicConfig() {
  const { data } = await api.get('/public/config');
  return data.data;
}

export async function fetchMe() {
  const { data } = await api.get('/auth/me');
  return data.data;
}

export async function loginRequest(payload) {
  const { data } = await api.post('/auth/login', payload);
  return data.data;
}

export async function registerBuyerRequest(payload) {
  const { data } = await api.post('/auth/register', payload);
  return data.data;
}

export async function registerOrganizerRequest(payload) {
  const { data } = await api.post('/auth/register-organizer', payload);
  return data.data;
}

export async function logoutRequest() {
  const { data } = await api.post('/auth/logout');
  return data;
}

export async function requestOtpCode(payload) {
  const { data } = await api.post('/auth/otp/request', payload);
  return data.data;
}

export async function verifyOtpCode(payload) {
  const { data } = await api.post('/auth/otp/verify', payload);
  return data.data;
}
