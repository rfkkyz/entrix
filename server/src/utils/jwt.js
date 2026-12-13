import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const ACCESS_COOKIE_NAME = 'entrix_access_token';
export const REFRESH_COOKIE_NAME = 'entrix_refresh_token';

export function signAccessToken(payload) {
  return jwt.sign(payload, env.jwt.accessSecret, {
    expiresIn: env.jwt.accessExpiresIn,
  });
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwt.accessSecret);
}

export function signRefreshToken(payload) {
  return jwt.sign(payload, env.jwt.refreshSecret, {
    expiresIn: env.jwt.refreshExpiresIn,
  });
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, env.jwt.refreshSecret);
}

// Token sementara untuk akses e-tiket tamu setelah verifikasi nomor pesanan + email
export function signGuestOrderToken(orderNumber) {
  return jwt.sign({ scope: 'guest_order', orderNumber }, env.jwt.accessSecret, {
    expiresIn: '2h',
  });
}

export function verifyGuestOrderToken(token, expectedOrderNumber) {
  try {
    const decoded = jwt.verify(token, env.jwt.accessSecret);
    return (
      decoded?.scope === 'guest_order' &&
      decoded?.orderNumber === expectedOrderNumber
    );
  } catch {
    return false;
  }
}

// Simpan hash SHA-256 di database agar refresh token asli tidak tersimpan polos
export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function setAuthCookies(res, accessToken, refreshToken) {
  const baseCookieOptions = {
    httpOnly: true,
    secure: env.cookie.secure,
    sameSite: env.cookie.sameSite,
    path: '/',
  };

  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    ...baseCookieOptions,
    maxAge: 15 * 60 * 1000, // 15 menit
  });

  if (refreshToken) {
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      ...baseCookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 hari
    });
  }
}

export function clearAuthCookies(res) {
  const baseCookieOptions = {
    httpOnly: true,
    secure: env.cookie.secure,
    sameSite: env.cookie.sameSite,
    path: '/',
  };

  res.clearCookie(ACCESS_COOKIE_NAME, baseCookieOptions);
  res.clearCookie(REFRESH_COOKIE_NAME, baseCookieOptions);
}
