import { createContext, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchMe,
  fetchPublicConfig,
  loginRequest,
  logoutRequest,
  registerBuyerRequest,
  registerOrganizerRequest,
  verifyOtpCode,
} from '../services/authService';
import { setApiTenantSlug } from '../services/api';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [selectedTenantSlug, setSelectedTenantSlug] = useState(
    () => localStorage.getItem('entrix_active_tenant') || ''
  );

  // Ambil konfigurasi platform & deteksi tenant subdomain jika ada
  const configQuery = useQuery({
    queryKey: ['public-config'],
    queryFn: fetchPublicConfig,
    staleTime: 5 * 60 * 1000,
  });

  // Ambil sesi user yang sedang login (via cookie httpOnly)
  const meQuery = useQuery({
    queryKey: ['auth-me'],
    queryFn: fetchMe,
    retry: false,
  });

  const user = meQuery.data?.user || null;
  const platformConfig = configQuery.data || {
    appName: 'ENTRIX',
    appSlogan: 'Platform Tiket Event Multi-Tenant Indonesia',
    googleOAuthEnabled: false,
    redisEnabled: false,
    activeTenant: null,
  };

  // Tentukan tenant aktif: prioritaskan subdomain aktif -> pilihan user -> tenant pertama user
  const tenantMemberships = useMemo(() => {
    if (!user?.memberships) return [];
    return user.memberships.filter((m) => m.tenantId && m.tenant);
  }, [user]);

  const activeTenantSlug = useMemo(() => {
    if (platformConfig.activeTenant?.slug) {
      return platformConfig.activeTenant.slug;
    }
    if (
      selectedTenantSlug &&
      tenantMemberships.some((m) => m.tenant?.slug === selectedTenantSlug)
    ) {
      return selectedTenantSlug;
    }
    return tenantMemberships[0]?.tenant?.slug || '';
  }, [platformConfig.activeTenant, selectedTenantSlug, tenantMemberships]);

  useEffect(() => {
    setApiTenantSlug(activeTenantSlug);
  }, [activeTenantSlug]);

  function selectTenantSlug(slug) {
    setSelectedTenantSlug(slug);
    if (slug) {
      localStorage.setItem('entrix_active_tenant', slug);
    } else {
      localStorage.removeItem('entrix_active_tenant');
    }
    setApiTenantSlug(slug);
    queryClient.invalidateQueries({ queryKey: ['tenant-summary'] });
    queryClient.invalidateQueries({ queryKey: ['tenant-members'] });
    queryClient.invalidateQueries({ queryKey: ['tenant-domains'] });
  }

  function hasPlatformPermission(permCode) {
    if (!user?.memberships) return false;
    return user.memberships.some(
      (m) =>
        m.scope === 'platform' &&
        (m.roleCode === 'super_admin' || m.permissions?.includes(permCode))
    );
  }

  function hasTenantPermission(permCode, slug = activeTenantSlug) {
    if (!user?.memberships || !slug) return false;
    return user.memberships.some(
      (m) => m.tenant?.slug === slug && m.permissions?.includes(permCode)
    );
  }

  async function login(credentials) {
    const data = await loginRequest(credentials);
    await queryClient.invalidateQueries({ queryKey: ['auth-me'] });
    return data;
  }

  async function verifyOtp(payload) {
    const data = await verifyOtpCode(payload);
    await queryClient.invalidateQueries({ queryKey: ['auth-me'] });
    return data;
  }

  async function registerBuyer(payload) {
    const data = await registerBuyerRequest(payload);
    await queryClient.invalidateQueries({ queryKey: ['auth-me'] });
    return data;
  }

  async function registerOrganizer(payload) {
    const data = await registerOrganizerRequest(payload);
    await queryClient.invalidateQueries({ queryKey: ['auth-me'] });
    return data;
  }

  async function logout() {
    await logoutRequest();
    localStorage.removeItem('entrix_active_tenant');
    setSelectedTenantSlug('');
    setApiTenantSlug(null);
    queryClient.setQueryData(['auth-me'], null);
    queryClient.clear();
  }

  const value = {
    user,
    isAuthenticated: Boolean(user),
    isAuthLoading: meQuery.isLoading,
    platformConfig,
    tenantMemberships,
    activeTenantSlug,
    selectTenantSlug,
    hasPlatformPermission,
    hasTenantPermission,
    login,
    verifyOtp,
    registerBuyer,
    registerOrganizer,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
