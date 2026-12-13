import axios from 'axios';

// Menyimpan slug tenant aktif untuk dikirim ke backend via header X-Tenant-Slug
let activeTenantSlug = null;

export function setApiTenantSlug(slug) {
  activeTenantSlug = slug || null;
}

export const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true, // Wajib agar cookie httpOnly JWT ikut terkirim
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  if (activeTenantSlug && !config.headers['X-Tenant-Slug']) {
    config.headers['X-Tenant-Slug'] = activeTenantSlug;
  }
  return config;
});

let refreshPromise = null;

// Interceptor refresh token otomatis ketika access token kedaluwarsa (401)
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const url = originalRequest?.url || '';

    const isAuthRoute =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/otp');

    if (status === 401 && !originalRequest._retry && !isAuthRoute) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = api.post('/auth/refresh').finally(() => {
            refreshPromise = null;
          });
        }
        await refreshPromise;
        return api(originalRequest);
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);
