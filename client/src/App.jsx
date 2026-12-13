import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';

import { PublicLayout } from './layouts/PublicLayout';
import { TenantLayout } from './layouts/TenantLayout';
import { AdminLayout } from './layouts/AdminLayout';
import { ScannerLayout } from './layouts/ScannerLayout';

import { HomePage } from './pages/public/HomePage';
import { EventsCatalogPage } from './pages/public/EventsCatalogPage';
import { EventDetailPage } from './pages/public/EventDetailPage';
import { CheckoutPage } from './pages/public/CheckoutPage';
import { OrderPaymentPage } from './pages/public/OrderPaymentPage';
import { GuestOrderLookupPage } from './pages/public/GuestOrderLookupPage';
import { MyTicketsPage } from './pages/public/MyTicketsPage';
import { TenantStorefrontPage } from './pages/public/TenantStorefrontPage';
import { LoginPage } from './pages/public/LoginPage';
import { RegisterPage } from './pages/public/RegisterPage';
import { ForbiddenPage } from './pages/public/ForbiddenPage';

import { TenantDashboardPage } from './pages/tenant/TenantDashboardPage';
import { TenantEventsPage } from './pages/tenant/TenantEventsPage';
import { TenantEventEditorPage } from './pages/tenant/TenantEventEditorPage';
import { TenantPromosPage } from './pages/tenant/TenantPromosPage';
import { TenantOrdersPage } from './pages/tenant/TenantOrdersPage';
import { TenantGatesPage } from './pages/tenant/TenantGatesPage';
import { TenantCheckInLivePage } from './pages/tenant/TenantCheckInLivePage';
import { TenantKycPage } from './pages/tenant/TenantKycPage';
import { TenantTeamPage } from './pages/tenant/TenantTeamPage';
import { TenantSettingsPage } from './pages/tenant/TenantSettingsPage';

import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminTenantsPage } from './pages/admin/AdminTenantsPage';
import { AdminEventsPage } from './pages/admin/AdminEventsPage';
import { AdminKycPage } from './pages/admin/AdminKycPage';
import { AdminRbacPage } from './pages/admin/AdminRbacPage';
import { AdminAuditLogsPage } from './pages/admin/AdminAuditLogsPage';

import { ScannerLobbyPage } from './pages/scanner/ScannerLobbyPage';
import { ScannerInvitePage } from './pages/scanner/ScannerInvitePage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Area 1: Publik & Marketplace */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/events" element={<EventsCatalogPage />} />
              <Route path="/event/:slug" element={<EventDetailPage />} />
              <Route path="/checkout/:slug" element={<CheckoutPage />} />
              <Route path="/checkout/order/:orderNumber" element={<OrderPaymentPage />} />
              <Route path="/cek-tiket" element={<GuestOrderLookupPage />} />
              <Route
                path="/my-tickets"
                element={
                  <ProtectedRoute>
                    <MyTicketsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/o/:tenantSlug" element={<TenantStorefrontPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forbidden" element={<ForbiddenPage />} />
            </Route>

            {/* Area 2: Dashboard Tenant (Penyelenggara / EO) */}
            <Route
              path="/tenant"
              element={
                <ProtectedRoute permission="tenant.dashboard.read">
                  <TenantLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<TenantDashboardPage />} />
              <Route
                path="events"
                element={
                  <ProtectedRoute permission="tenant.event.manage">
                    <TenantEventsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="events/new"
                element={
                  <ProtectedRoute permission="tenant.event.manage">
                    <TenantEventEditorPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="events/:eventId/edit"
                element={
                  <ProtectedRoute permission="tenant.event.manage">
                    <TenantEventEditorPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="promos"
                element={
                  <ProtectedRoute permission="tenant.promo.manage">
                    <TenantPromosPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="orders"
                element={
                  <ProtectedRoute permission="tenant.dashboard.read">
                    <TenantOrdersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="gates"
                element={
                  <ProtectedRoute permission="tenant.event.manage">
                    <TenantGatesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="checkin-live"
                element={
                  <ProtectedRoute permission="tenant.dashboard.read">
                    <TenantCheckInLivePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="kyc"
                element={
                  <ProtectedRoute permission="tenant.settings.manage">
                    <TenantKycPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="team"
                element={
                  <ProtectedRoute permission="tenant.team.read">
                    <TenantTeamPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="settings"
                element={
                  <ProtectedRoute permission="tenant.settings.manage">
                    <TenantSettingsPage />
                  </ProtectedRoute>
                }
              />
            </Route>

            {/* Area 3: Panel Super Admin & Staf Platform */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute permission="platform.dashboard.read">
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<AdminDashboardPage />} />
              <Route
                path="tenants"
                element={
                  <ProtectedRoute permission="platform.tenant.read">
                    <AdminTenantsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="events"
                element={
                  <ProtectedRoute permission="platform.event.moderate">
                    <AdminEventsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="kyc"
                element={
                  <ProtectedRoute permission="platform.kyc.verify">
                    <AdminKycPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="rbac"
                element={
                  <ProtectedRoute permission="platform.role.manage">
                    <AdminRbacPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="audit-logs"
                element={
                  <ProtectedRoute permission="platform.audit.read">
                    <AdminAuditLogsPage />
                  </ProtectedRoute>
                }
              />
            </Route>

            {/* Area 4: Scanner Check-in PWA (Gate Staff) */}
            <Route path="/scanner/invite" element={<ScannerInvitePage />} />
            <Route
              path="/scanner"
              element={
                <ProtectedRoute permission="scanner.access">
                  <ScannerLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<ScannerLobbyPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
