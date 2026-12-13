-- ============================================================================
-- ENTRIX PBD: Pemisahan Akun Basis Data (Least Privilege) & Append-Only Audit
-- ============================================================================

CREATE USER IF NOT EXISTS 'entrix_public'@'localhost' IDENTIFIED BY 'EntrixPublic#2026';
CREATE USER IF NOT EXISTS 'entrix_tenant'@'localhost' IDENTIFIED BY 'EntrixTenant#2026';
CREATE USER IF NOT EXISTS 'entrix_admin'@'localhost' IDENTIFIED BY 'EntrixAdmin#2026';

-- 1. Akun Publik: hanya baca katalog & buat pesanan via stored procedure
GRANT SELECT ON entrix_dev.events TO 'entrix_public'@'localhost';
GRANT SELECT ON entrix_dev.event_sessions TO 'entrix_public'@'localhost';
GRANT SELECT ON entrix_dev.venues TO 'entrix_public'@'localhost';
GRANT SELECT ON entrix_dev.ticket_types TO 'entrix_public'@'localhost';
GRANT SELECT ON entrix_dev.v_popular_events TO 'entrix_public'@'localhost';
GRANT EXECUTE ON PROCEDURE entrix_dev.sp_reserve_ticket_stock TO 'entrix_public'@'localhost';
GRANT EXECUTE ON FUNCTION entrix_dev.fn_valid_phone_id TO 'entrix_public'@'localhost';

-- 2. Akun Tenant/EO: baca & kelola event/order + baca view tersamarkan
GRANT SELECT, INSERT, UPDATE ON entrix_dev.events TO 'entrix_tenant'@'localhost';
GRANT SELECT, INSERT, UPDATE ON entrix_dev.ticket_types TO 'entrix_tenant'@'localhost';
GRANT SELECT ON entrix_dev.v_tenant_sales_masked TO 'entrix_tenant'@'localhost';
GRANT SELECT ON entrix_dev.v_daily_sales TO 'entrix_tenant'@'localhost';
GRANT SELECT, INSERT ON entrix_dev.audit_logs TO 'entrix_tenant'@'localhost';

-- 3. Akun Admin Aplikasi: penuh kecuali UPDATE/DELETE pada audit_logs (append-only)
GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE ON entrix_dev.* TO 'entrix_admin'@'localhost';
REVOKE UPDATE, DELETE ON entrix_dev.audit_logs FROM 'entrix_admin'@'localhost';
REVOKE UPDATE, DELETE ON entrix_dev.audit_logs FROM 'entrix_tenant'@'localhost';

FLUSH PRIVILEGES;
