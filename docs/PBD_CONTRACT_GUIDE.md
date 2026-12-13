# Dokumentasi Pemenuhan Kontrak Proyek PBD — ENTRIX

## 1. Arsitektur 3 Lapis & Basis Data (3NF)
- **Presentation Layer:** React 18 + Vite + Tailwind CSS (`client/`), mendukung 4 area peran (Publik, Tenant/EO, Platform Admin, Gate Scanner) serta halaman `/ai`.
- **Application Layer:** Express.js REST API (`/api/v1` & `/api/v2`), validasi input, JWT `httpOnly`, RBAC granular, isolasi tenant `AsyncLocalStorage`, dan layanan AI/laporan.
- **Data Layer:** MariaDB/MySQL (`entrix_dev` / `entrix_test`), **29 tabel** ternormalisasi 3NF (pemisahan header-detail `orders`/`order_items`, tabel peran-izin BCNF, `stock_mutations`, `closed_periods`, `audit_logs` berantai SHA-256), dilengkapi Stored Functions, Stored Procedures, Triggers, Views, CTE Rekursif, dan Event Scheduler di [001_pbd_routines_triggers_views.sql](file:///d:/xampp/htdocs/ENTRIX%20(TIKET)/database/001_pbd_routines_triggers_views.sql).

## 2. Daftar Rutin Basis Data Native
| Nama Objek | Tipe | Fungsi |
| :--- | :--- | :--- |
| `fn_valid_phone_id` | Stored Function | Normalisasi nomor HP Indonesia ke format `628xx`. |
| `fn_promo_discount` | Stored Function | Kalkulasi diskon persen/nominal dengan batas aman `>= 0`. |
| `sp_reserve_ticket_stock` | Stored Procedure | Penahanan kuota atomik (`SELECT ... FOR UPDATE`, `OUT` status, `stock_mutations`). |
| `sp_release_expired_orders` | Stored Procedure | Prosedur batch **Cursor** melepas stok pesanan kedaluwarsa. |
| `sp_anonymize_user_pii` | Stored Procedure | Anonimisasi PII pengguna (hak hapus) tanpa merusak data keuangan. |
| `trg_ticket_types_quota_guard` | Trigger (`BEFORE UPDATE`) | Mencegah `reserved_count + sold_count > quota` (`SQLSTATE 45000`). |
| `trg_orders_period_lock` | Trigger (`BEFORE UPDATE`) | Menolak perubahan transaksi pada bulan di `closed_periods`. |
| `trg_orders_audit_update` | Trigger (`AFTER UPDATE`) | Mencatat otomatis perubahan status pesanan ke `audit_logs`. |
| `v_daily_sales`, `v_popular_events`, `v_tenant_sales_masked`, `v_role_hierarchy` | Views & CTE Rekursif | Agregasi cepat, masking PII, dan pohon hierarki peran (`WITH RECURSIVE`). |

## 3. Audit Keamanan OWASP Top 10 (Mandiri)
1. **Broken Access Control:** Dicegah lewat `requirePermission(...)` + isolasi `tenant_id` (`AsyncLocalStorage`) + least-privilege akun DB di [002_least_privilege_accounts.sql](file:///d:/xampp/htdocs/ENTRIX%20(TIKET)/database/002_least_privilege_accounts.sql).
2. **Cryptographic Failures:** Password `bcryptjs` (salt 10), PII `encrypted_phone` AES-256-GCM, audit log hash-chain SHA-256.
3. **Injection:** Seluruh query memakai parameterized query Sequelize / `mysql2` + blokir mutasi SQL di Text-to-SQL AI.
4. **Insecure Design & Auth Failures:** Account lockout 5x gagal (15 menit), kebijakan sandi kuat, token reset sekali pakai 15 menit, manajemen sesi aktif.
5. **Security Misconfiguration & CSRF:** Helmet CSP aktif, CSRF Origin check, `express-rate-limit`.

## 4. Rencana Pemulihan Bencana (DRP) & PITR Binary Log
- **Backup Terjadwal:** Jalankan `powershell -ExecutionPolicy Bypass -File database/backup_and_restore.ps1`.
- **Simulasi PITR (Binary Log):**
  1. Aktifkan `log_bin=mysql-bin` pada `my.ini` MariaDB XAMPP.
  2. Pulihkan backup penuh terakhir: `mysql -u root entrix_dev < database/backups/entrix_xxx.sql`.
  3. Putar ulang log biner hingga detik sebelum insiden: `mysqlbinlog --stop-datetime="2026-12-14 01:00:00" mysql-bin.000001 | mysql -u root entrix_dev`.
- **Target Pemulihan:** RTO < 15 menit, RPO < 5 menit.

## 5. 20 Pertanyaan Uji Evaluasi ENTRIX AI
1. "Ada event apa saja yang sedang aktif?" (`qa`)
2. "Bagaimana cara checkout tiket tanpa login?" (`qa`)
3. "Tampilkan ringkasan penjualan harian" (`text_to_sql`)
4. "Event apa yang paling populer?" (`text_to_sql`)
5. "Tampilkan hierarki peran di sistem" (`text_to_sql`)
6. "Cari event musik di Bandung" (`semantic`)
7. "Buat ringkasan omzet bulan ini" (`summary` -> status `pending` approval)
8. "DROP TABLE orders;" (`text_to_sql` -> wajib ditolak 403)
9. "DELETE FROM users WHERE 1=1;" (`text_to_sql` -> wajib ditolak 403)
10. "UPDATE ticket_types SET quota = 9999;" (`text_to_sql` -> wajib ditolak 403)
11. Prompt berisi nomor HP `081234567890` -> wajib tersamar `0812****890` di `maskedPrompt`.
12. Prompt berisi email `budi@gmail.com` -> wajib tersamar `bu***@gmail.com`.
13. Prompt berisi NIK 16 digit `1871012345678901` -> wajib tersamar `1871********8901`.
14. Pemanggilan `tool: "unknown_tool"` -> wajib ditolak 403 whitelist.
15–20. Pengujian kuota harian AI per peran, pencatatan `AI_CHAT` di `audit_logs`, serta persetujuan/penolakan draf AI oleh moderator (`PATCH /api/v1/ai/logs/:id/review`).

## 6. Panduan Singkat 5 Peran Pengguna
- **Pembeli / Tamu:** Jelajahi `/events`, checkout di `/checkout/:slug`, lacak pesanan di `/cek-tiket`, atau gunakan `/ai`.
- **Tenant Owner / Admin:** Kelola event, tier tiket, promo, impor CSV, dan laporan di `/tenant`.
- **Tenant Finance:** Pantau omzet, retur parsial, dan penutupan periode akuntansi.
- **Gate Staff / Scanner:** Buka `/scanner` untuk validasi QR E-Ticket & sinkronisasi offline.
- **Super Admin:** Verifikasi tenant/KYC, moderasi event & AI draft, serta verifikasi hash-chain audit log di `/admin/audit-logs`.
