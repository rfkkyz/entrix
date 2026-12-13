# ENTRIX — Platform Tiket Event Multi-Tenant

Platform penjualan tiket event multi-tenant (SaaS) berbasis **JavaScript murni (ES Modules)**, **Express.js**, **Sequelize + MySQL**, dan **React + Vite + Tailwind CSS**.

---

## Struktur Folder Utama

```text
ENTRIX (TIKET)/
├── package.json             # Script root untuk menjalankan backend + frontend bersamaan (npm run dev)
├── .env.example             # Template konfigurasi lingkungan (nama brand, database, JWT, Redis, OAuth)
├── docker-compose.yml       # Opsional: container MySQL 8 & Redis untuk development
├── server/                  # Backend REST API (Express.js)
│   ├── .sequelizerc         # Mengarahkan Sequelize CLI ke src/config/database.cjs & folder migrations/seeders
│   ├── src/
│   │   ├── config/          # Koneksi env, MySQL/Sequelize, Redis (+ fallback in-memory), Passport Google
│   │   ├── models/          # Definisi tabel Sequelize, relasi, dan hook isolasi multi-tenant
│   │   ├── migrations/      # Skema migrasi database MySQL terurut
│   │   ├── seeders/         # Data awal: paket langganan, RBAC permission, role, 2 tenant, & user demo
│   │   ├── middlewares/     # resolveTenant, authenticate (httpOnly JWT), authorize (RBAC), validasi, rate limit
│   │   ├── utils/           # AsyncLocalStorage tenantContext, JWT helper, logger, dan pencatat AuditLog
│   │   ├── services/        # Logika bisnis (auth, tenant, admin)
│   │   ├── controllers/     # Penangan request & response HTTP
│   │   ├── routes/          # Daftar endpoint REST API (/api/v1/...)
│   │   └── scripts/         # Script bantu seperti initDb.js (membuat database otomatis)
│   └── tests/               # Pengujian otomatis Jest + Supertest (Auth, RBAC, Isolasi Tenant)
└── client/                  # Frontend React (Vite + Tailwind CSS, JSX murni)
    └── src/
        ├── context/         # AuthContext (user login, permission, dan tenant aktif)
        ├── hooks/           # Custom hooks (useAuth)
        ├── services/        # Pemanggilan API memakai Axios + auto-refresh token cookie
        ├── components/      # Komponen UI reusable & ProtectedRoute berbasis permission
        ├── layouts/         # 4 Layout Area: PublicLayout, TenantLayout, AdminLayout, ScannerLayout
        └── pages/           # Halaman per area (public/, tenant/, admin/, scanner/)
```

---

## Cara Setup & Menjalankan di Lokal

### 1. Prasyarat
- **Node.js** versi LTS (v20+ / v24+)
- **MySQL 8** atau **MariaDB (XAMPP)** berjalan di port `3306`
- *(Opsional)* **Redis** — jika tidak terpasang, backend otomatis memakai mode fallback in-memory di lokal.

### 2. Instalasi & Konfigurasi
1. Salin `.env.example` menjadi `.env`:
   ```bash
   cp .env.example .env
   ```
   *(Atau duplikat secara manual di Windows dan sesuaikan `DB_USER`, `DB_PASS`, `APP_NAME` bila perlu.)*
2. Install seluruh dependensi root, server, dan client:
   ```bash
   npm run install:all
   ```
3. Buat database `entrix_dev` & `entrix_test`, jalankan migrasi, lalu isi data seed:
   ```bash
   node server/src/scripts/initDb.js
   npm run db:migrate
   npm run db:seed
   ```
4. Jalankan backend API dan frontend React secara bersamaan:
   ```bash
   npm run dev
   ```
   - **Frontend React:** http://localhost:5173
   - **Backend REST API:** http://localhost:5001/api/v1/health
   - **Etalase Tenant 1:** http://localhost:5173/o/konser-nusantara *(atau `http://konser-nusantara.localhost:5173`)*
   - **Etalase Tenant 2:** http://localhost:5173/o/komunitas-kreatif

---

## Variabel `.env` Penting

| Variabel | Fungsi | Nilai Default Lokal |
| :--- | :--- | :--- |
| `APP_NAME` | Nama merek platform yang tampil di UI | `ENTRIX` |
| `PORT` | Port server Express | `5001` |
| `CLIENT_URL` | Origin frontend untuk CORS | `http://localhost:5173` |
| `APP_BASE_DOMAIN` | Domain dasar untuk deteksi subdomain tenant | `localhost` |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_TEST_NAME`, `DB_USER`, `DB_PASS` | Koneksi database MySQL/MariaDB | `127.0.0.1`, `3306`, `entrix_dev`, `entrix_test`, `root`, kosong |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Kunci penandatangan token JWT (`httpOnly` cookie) | String acak dev |
| `REDIS_URL` | URL Redis (kosongkan untuk fallback in-memory) | *(kosong)* |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Kredensial Google OAuth 2.0 (opsional) | *(kosong)* |

---

## Akun Seed (Password Semua Akun: `Entrix123!`)

| Area / Lingkup | Email | Role | Tenant |
| :--- | :--- | :--- | :--- |
| **Platform** | `admin@entrix.id` | Super Admin | - |
| **Platform** | `moderator@entrix.id` | Moderator Event | - |
| **Platform** | `finance@entrix.id` | Finance Platform | - |
| **Platform** | `cs@entrix.id` | Customer Support | - |
| **Tenant 1** | `owner.nusantara@entrix.id` | Tenant Owner | Konser Nusantara (`konser-nusantara`) |
| **Tenant 1** | `admin.nusantara@entrix.id` | Tenant Admin | Konser Nusantara (`konser-nusantara`) |
| **Tenant 1** | `finance.nusantara@entrix.id` | Tenant Finance | Konser Nusantara (`konser-nusantara`) |
| **Tenant 1** | `scanner.nusantara@entrix.id` | Gate Staff / Scanner | Konser Nusantara (`konser-nusantara`) |
| **Tenant 2** | `owner.kreatif@entrix.id` | Tenant Owner | Komunitas Kreatif Bandung (`komunitas-kreatif`) |
| **Tenant 2** | `scanner.kreatif@entrix.id` | Gate Staff / Scanner | Komunitas Kreatif Bandung (`komunitas-kreatif`) |
| **Publik** | `pembeli@entrix.id` | Pembeli / Pengunjung | - |

---

## Menjalankan Pengujian (Tests)

Jalankan suite Jest + Supertest (Auth, RBAC, dan **Tenant Isolation**):
```bash
npm test
```
