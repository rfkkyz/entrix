-- ============================================================================
-- ENTRIX PBD: Skrip Pemasangan Sekali Jalan (Database Installer)
-- Jalankan: mysql -u root < database/install.sql
-- ============================================================================

CREATE DATABASE IF NOT EXISTS entrix_dev
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS entrix_test
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE entrix_dev;

-- Catatan:
-- 1. Jalankan `npm run db:migrate --prefix server` dan `npm run db:seed --prefix server`
--    untuk membuat seluruh 29 tabel, data seed RBAC, serta routines/triggers/views.
-- 2. Atau jalankan rutin SQL secara manual:
--    SOURCE database/001_pbd_routines_triggers_views.sql;
--    SOURCE database/002_least_privilege_accounts.sql;
