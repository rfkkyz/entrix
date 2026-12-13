import * as authService from '../services/authService.js';
import {
  setAuthCookies,
  clearAuthCookies,
  REFRESH_COOKIE_NAME,
} from '../utils/jwt.js';

export async function registerBuyer(req, res, next) {
  try {
    const result = await authService.registerBuyer({
      ...req.body,
      req,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken);
    return res.status(201).json({
      success: true,
      message: 'Registrasi pembeli berhasil.',
      data: { user: result.user },
    });
  } catch (error) {
    return next(error);
  }
}

export async function registerOrganizer(req, res, next) {
  try {
    const result = await authService.registerOrganizer({
      ...req.body,
      req,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken);
    return res.status(201).json({
      success: true,
      message: 'Akun penyelenggara (EO) berhasil dibuat.',
      data: { user: result.user },
    });
  } catch (error) {
    return next(error);
  }
}

export async function login(req, res, next) {
  try {
    const result = await authService.loginWithPassword({
      email: req.body.email,
      password: req.body.password,
      req,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken);
    return res.json({
      success: true,
      message: 'Login berhasil.',
      data: { user: result.user },
    });
  } catch (error) {
    return next(error);
  }
}

export async function refresh(req, res, next) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    const result = await authService.refreshSession({ rawRefreshToken, req });
    setAuthCookies(res, result.accessToken, result.refreshToken);
    return res.json({
      success: true,
      message: 'Sesi diperbarui.',
      data: { user: result.user },
    });
  } catch (error) {
    clearAuthCookies(res);
    return next(error);
  }
}

export async function logout(req, res, next) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    await authService.logout({
      rawRefreshToken,
      userId: req.user?.id || null,
      req,
    });
    clearAuthCookies(res);
    return res.json({
      success: true,
      message: 'Logout berhasil.',
    });
  } catch (error) {
    return next(error);
  }
}

export async function me(req, res) {
  return res.json({
    success: true,
    data: {
      user: req.user,
      resolvedTenant: req.tenant
        ? { id: req.tenant.id, name: req.tenant.name, slug: req.tenant.slug }
        : null,
    },
  });
}

export async function requestOtp(req, res, next) {
  try {
    const result = await authService.requestOtp(req.body);
    return res.json({
      success: true,
      message: `Kode OTP telah dikirim via ${result.channel}.`,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function verifyOtp(req, res, next) {
  try {
    const result = await authService.verifyOtp({
      identifier: req.body.identifier,
      code: req.body.code,
      req,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken);
    return res.json({
      success: true,
      message: 'Verifikasi OTP berhasil.',
      data: { user: result.user },
    });
  } catch (error) {
    return next(error);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const data = await authService.forgotPassword({ email: req.body.email, req });
    return res.json({ success: true, message: 'Instruksi reset kata sandi telah dikirim.', data });
  } catch (error) {
    return next(error);
  }
}

export async function resetPassword(req, res, next) {
  try {
    await authService.resetPassword({ ...req.body, req });
    return res.json({ success: true, message: 'Kata sandi berhasil direset.' });
  } catch (error) {
    return next(error);
  }
}

export async function changePassword(req, res, next) {
  try {
    await authService.changePassword({
      userId: req.user.id,
      oldPassword: req.body.oldPassword,
      newPassword: req.body.newPassword,
      req,
    });
    return res.json({ success: true, message: 'Kata sandi berhasil diperbarui.' });
  } catch (error) {
    return next(error);
  }
}

export async function listSessions(req, res, next) {
  try {
    const data = await authService.listActiveSessions(req.user.id);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function logoutAll(req, res, next) {
  try {
    await authService.revokeAllSessions(req.user.id, req);
    clearAuthCookies(res);
    return res.json({ success: true, message: 'Semua sesi perangkat telah diakhiri.' });
  } catch (error) {
    return next(error);
  }
}

export async function loginHistory(req, res, next) {
  try {
    const data = await authService.getLoginHistory(req.user.id);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function generateApiKey(req, res, next) {
  try {
    const data = await authService.generateApiKey(req.user.id, req);
    return res.status(201).json({ success: true, message: 'API Key berhasil dibuat (simpan sekarang).', data });
  } catch (error) {
    return next(error);
  }
}

export async function revokeApiKey(req, res, next) {
  try {
    await authService.revokeApiKey(req.user.id, req);
    return res.json({ success: true, message: 'API Key berhasil dicabut.' });
  } catch (error) {
    return next(error);
  }
}

export async function updatePreferences(req, res, next) {
  try {
    const data = await authService.updatePreferences(req.user.id, req.body);
    return res.json({ success: true, message: 'Preferensi disimpan.', data });
  } catch (error) {
    return next(error);
  }
}

export async function acceptPrivacy(req, res, next) {
  try {
    const data = await authService.acceptPrivacyPolicy(req.user.id);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function exportPersonalData(req, res, next) {
  try {
    const data = await authService.exportMyPersonalData(req.user.id);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function anonymizeAccount(req, res, next) {
  try {
    const data = await authService.anonymizeMyAccount(req.user.id, req);
    clearAuthCookies(res);
    return res.json({ success: true, message: 'Data pribadi telah dianonimkan.', data });
  } catch (error) {
    return next(error);
  }
}
