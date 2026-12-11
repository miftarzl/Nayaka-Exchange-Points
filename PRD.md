# PRD: Nayaka Exchange Point

## 1. Ringkasan Produk
**Nayaka Exchange Point** adalah platform web agregator penukaran poin loyalitas (*loyalty points*) dan *rewards* dari berbagai aplikasi/perusahaan partner menjadi saldo uang di **Nayaka Wallet**.

Platform ini mendukung dua jalur integrasi partner:
1. **Voucher Claim (Async):** Partner meminta kode voucher via API, user mengklaim kode tersebut di web Nayaka sebelum masa berlaku habis.
2. **Direct Point Transfer (Sync):** Partner langsung mentransfer/mengonversi poin user menjadi saldo di Nayaka Wallet melalui API.

---

## 2. Tujuan & Ruang Lingkup MVP
**Tujuan MVP:**
- Memungkinkan partner terintegrasi dengan aman dan *idempotent* (tidak ada *double credit*).
- Memungkinkan user memiliki akun, melihat saldo wallet, mengklaim voucher, dan melihat riwayat transaksi.
- Memungkinkan admin internal mengelola partner, kurs konversi poin, serta memantau transaksi dan rekonsiliasi.

**Di luar ruang lingkup MVP (Fase Berikutnya):**
- Aplikasi mobile native (Android/iOS) — cukup responsive web dulu.
- KYC / Verifikasi KTP otomatis penuh (di MVP cukup verifikasi kesesuaian nama akun & rekening bank).

---

## 3. Aktor & Peran
1. **User (End-User):** Pengguna yang menukar poin dari aplikasi partner, menyimpan saldo di Nayaka Wallet, dan mengajukan pencairan dana (*withdraw*).
2. **Partner (B2B):** Perusahaan/aplikasi pihak ketiga (misal: Telkomsel, e-commerce, perbankan) yang terhubung melalui Partner API.
3. **Admin Nayaka:** Tim internal yang mengelola akun partner, memantau transaksi/voucher, memproses/memantau pencairan dana, dan menangani komplain.
4. **Superadmin:** Pemegang otoritas tertinggi yang membuat/menonaktifkan akun Admin, mengatur *role & permission* (RBAC), melihat *audit log* sensitif, dan menyetujui perubahan konfigurasi kritikal.

---

## 4. Alur Utama (Core Flows)

### 4.1. Alur 1: Penukaran via Voucher (Partner API -> Claim)
1. User menukar poin di aplikasi partner (misal: Telkomsel).
2. Backend partner mengirim `POST /api/v1/partner/vouchers` ke Nayaka dengan header autentikasi + `Idempotency-Key`, menyertakan nominal/poin, `partner_tx_id`, dan durasi kedaluwarsa (atau menggunakan default).
3. Nayaka memvalidasi signature & kuota/deposit partner, lalu membuat kode voucher unik (misal: `NYK-XXXX-XXXX`) dengan status `ACTIVE` dan `expires_at`.
4. Nayaka mengembalikan kode voucher + `expires_at` ke partner untuk ditampilkan ke user.
5. User login ke web Nayaka Exchange Point, masuk ke menu **Klaim Voucher**, lalu memasukkan kode.
6. Sistem memvalidasi kode (ada, status `ACTIVE`, belum lewat `expires_at`), mengubah status voucher menjadi `CLAIMED`, dan menambahkan saldo ke wallet user secara atomik (*database transaction*).

### 4.2. Alur 2: Direct Point-to-Wallet Transfer (Partner API -> Direct Credit)
1. User memilih fitur "Tukar ke Nayaka Wallet" di aplikasi partner dan memasukkan nomor HP/email terdaftar (atau akun yang sudah di-*link*).
2. (Opsional) Backend partner memanggil `POST /api/v1/partner/accounts/inquiry` untuk memastikan akun Nayaka user valid.
3. Backend partner mengirim `POST /api/v1/partner/transfers` dengan `Idempotency-Key`, `partner_tx_id`, `user_identifier`, dan `amount` / `points`.
4. Nayaka memvalidasi signature, menghitung konversi (jika berbasis poin), dan langsung mengkreditkan saldo ke wallet user secara atomik.
5. Nayaka mengembalikan status `SUCCESS` beserta `nayaka_tx_id`. Saldo langsung muncul di dashboard user.

---

## 5. Kebutuhan Fungsional (Functional Requirements)

### 5.1. Web User
- **Autentikasi:** Registrasi & Login (Email/No. HP + Password/OTP).
- **Dashboard Wallet:** Menampilkan saldo aktif (IDR) dan ringkasan transaksi terakhir.
- **Klaim Voucher:** Form input kode voucher, validasi real-time, pesan error yang jelas (tidak ditemukan, sudah dipakai, kedaluwarsa).
- **Riwayat Transaksi:** Daftar mutasi masuk/keluar lengkap dengan sumber partner, waktu, dan status.
- **Pencairan Dana (Withdraw):**
  - Minimal saldo untuk pencairan adalah **Rp50.000**.
  - User mendaftarkan rekening bank tujuan; **nama pemilik rekening wajib sesuai** dengan nama lengkap terdaftar di akun Nayaka (dicek via *Bank Account Inquiry* API payment gateway / validasi admin sebelum pencairan diproses).
  - **Biaya Pencairan (ditanggung user):** dikenakan **biaya transfer bank** (misal BI-FAST) + **biaya layanan sebesar 5%** dari total dana yang dicairkan. UI wajib menampilkan rincian (`Nominal Cair`, `Biaya Layanan 5%`, `Biaya Transfer`, dan `Dana Bersih Diterima`) sebelum user konfirmasi.
  - Saldo langsung di-*hold*/debit secara atomik saat request dibuat, dan dikembalikan (*refund*) otomatis jika pencairan gagal/ditolak.

### 5.2. Partner API (REST JSON)
- `POST /api/v1/partner/vouchers` — Generate kode voucher berbatas waktu.
- `GET /api/v1/partner/vouchers/:code` — Cek status voucher (`ACTIVE`, `CLAIMED`, `EXPIRED`, `REVOKED`).
- `POST /api/v1/partner/accounts/inquiry` — Cek validitas akun user sebelum direct transfer.
- `POST /api/v1/partner/transfers` — Direct credit poin/uang ke wallet user.
- `GET /api/v1/partner/transactions/:partner_tx_id` — Cek status transaksi untuk rekonsiliasi.

### 5.3. Admin & Superadmin Dashboard
- **Manajemen Akun Admin (Khusus Superadmin):** Membuat akun Admin baru, menonaktifkan/suspend Admin, reset MFA/2FA, dan memantau *audit log* aktivitas Admin.
- **Manajemen Partner:** Tambah/nonaktifkan partner, generate/rotate API Key & Secret, atur kurs konversi poin dan batas *expiry* voucher.
- **Monitoring Voucher, Transaksi & Withdraw:** Pencarian berdasarkan kode voucher, `partner_tx_id`, atau user; fitur *revoke* voucher jika terjadi fraud; verifikasi & approval pencairan dana.
- **Rekonsiliasi & Deposit Partner:** Memantau total nilai voucher/transfer per partner untuk penagihan (*settlement*).

### 5.4. Split Bill Antar User
- Pembuat tagihan dapat memindai foto struk melalui PaddleOCR multilingual yang dijalankan pada server aplikasi, atau memasukkan item, pajak, dan service secara manual. Foto tidak dikirim ke vendor OCR, diproses sementara oleh layanan milik aplikasi, dan hasil OCR harus dapat dikoreksi sebelum request dikirim.
- Setiap item dapat dibagikan kepada user yang mengonsumsinya. Pajak dan service dialokasikan proporsional terhadap subtotal item masing-masing user, dengan pembulatan yang menjaga total tetap sama dengan tagihan.
- Teman ditambahkan melalui email akun. Sistem memverifikasi akun USER aktif dan menampilkan nama akun sebelum teman dimasukkan ke tagihan.
- Teman menerima request di dashboard dan dapat menyetujui atau menolak. Persetujuan mendebit bagian tagihan dari wallet teman dan mengkreditkannya ke wallet pembayar secara atomik; jika saldo tidak cukup, tidak ada transfer dan request tetap menunggu.
- Setiap debit dan kredit split bill dicatat sebagai transaksi ledger. Pengiriman request menggunakan idempotency key agar pengulangan request tidak membuat tagihan ganda.

---

## 6. Kebutuhan Non-Fungsional & Keamanan (Wajib untuk Fintech/Wallet)
1. **Ledger & Integritas Saldo:**
   - Gunakan pencatatan **immutable ledger** (`wallet_transactions`). Saldo tidak boleh di-update sembarangan tanpa mencatat entri mutasi.
   - Gunakan *atomic DB transaction* + row-level locking (`SELECT ... FOR UPDATE`) saat kredit/debit atau klaim voucher untuk mencegah *race condition* (misal: 1 voucher diklaim 2x bersamaan).
2. **Idempotency:**
   - Setiap endpoint mutasi Partner API wajib menerima header `Idempotency-Key`. Request duplikat dengan key sama harus mengembalikan response sebelumnya tanpa membuat voucher/saldo ganda.
3. **Keamanan Partner API:**
   - Autentikasi menggunakan **API Key + HMAC-SHA256 Signature** (timestamp + body) untuk mencegah *replay attack* dan manipulasi payload.
   - Rate limiting per partner dan per user (khususnya di endpoint klaim voucher untuk mencegah *brute-force* tebak kode).
4. **Format Kode Voucher:**
   - Gunakan *cryptographically secure random* (minimal 12–16 karakter alfanumerik tanpa huruf ambigu seperti `0/O`, `1/I`) agar tidak bisa ditebak.
5. **Penyimpanan File Aman (Cloudflare R2) & Keamanan Ekstra:**
   - **Cloudflare R2 (Private Bucket):** Menyimpan dokumen sensitif (lampiran partner, bukti transfer pencairan, arsip rekonsiliasi) tanpa akses publik — akses hanya via *Signed URL* berbatas waktu.
   - **Keamanan Berlapis:** Cloudflare WAF + Anti-DDoS + Turnstile (anti-bot di login/klaim/withdraw), wajib **2FA/MFA (TOTP)** untuk Admin & Superadmin, enkripsi kolom sensitif (nomor rekening/API secret) di database, serta **Audit Log** untuk setiap aksi Admin/Superadmin.
   - **Keamanan Login & Token:** Rate limit percobaan login gagal (misal maks 5x gagal -> *temporary lockout* / wajib Turnstile), *short-lived session/token* dengan rotasi refresh token, serta pembatasan jumlah sesi/device aktif per user (bisa *revoke all sessions* jika dicurigai ada pembajakan akun).

---

## 7. Rancangan Skema Database Inti (Ringkas)
- `users`: `id`, `email`, `phone`, `full_name`, `password_hash`, `role` (`USER`/`ADMIN`/`SUPERADMIN`), `two_factor_enabled`, `created_at`
- `bank_accounts`: `id`, `user_id`, `bank_code`, `account_number_encrypted`, `account_holder_name`, `is_verified`, `created_at`
- `withdrawals`: `id`, `user_id`, `bank_account_id`, `amount` (min `50000`), `service_fee` (5%), `transfer_fee` (biaya BI-FAST/bank), `net_amount` (`amount - service_fee - transfer_fee`), `status` (`PENDING`/`PROCESSING`/`SUCCESS`/`FAILED`/`REJECTED`), `proof_r2_key`, `created_at`
- `wallets`: `id`, `user_id` (unique), `balance` (BIGINT / DECIMAL, simpan dalam satuan terkecil/rupiah bulat), `updated_at`
- `partners`: `id`, `name`, `api_key`, `api_secret_hash`, `point_rate`, `status`, `created_at`
- `vouchers`: `id`, `partner_id`, `code` (unique), `partner_tx_id`, `amount`, `status` (`ACTIVE`/`CLAIMED`/`EXPIRED`/`REVOKED`), `expires_at`, `claimed_by`, `claimed_at`
- `split_bills`: `id`, `payer_user_id`, `idempotency_key`, `items`, `subtotal`, `tax_amount`, `service_amount`, `total_amount`, `status`, `created_at`
- `split_bill_members`: `id`, `bill_id`, `user_id`, `amount`, `status` (`PENDING`/`PAID`/`DECLINED`), `created_at`, `responded_at`
- `wallet_transactions`: `id`, `wallet_id`, `partner_id`, `type` (`VOUCHER_CLAIM`/`DIRECT_TRANSFER`/`WITHDRAWAL`/`SPLIT_BILL_TRANSFER`), `amount`, `balance_before`, `balance_after`, `reference_id`, `idempotency_key` (unique per partner), `created_at`

---

## 8. Rekomendasi Tech Stack

Pilihan stack difokuskan pada **kecepatan bangun MVP, keamanan transaksi uang, satu bahasa (TypeScript), dan mudah di-maintain**:

| Layer | Rekomendasi | Alasan |
| :--- | :--- | :--- |
| **Frontend & Web App** | **Next.js (App Router) + TypeScript** | Satu codebase untuk Web User dan Admin Dashboard, SEO/performa baik, ekosistem matang. |
| **UI Styling** | **Tailwind CSS + shadcn/ui** | Cepat membangun dashboard, tabel transaksi, dan form yang rapi & aksesibel. |
| **Backend / Partner API** | **Next.js Route Handlers** (MVP) atau **Hono / NestJS** (jika ingin service terpisah) | Validasi payload ketat dengan **Zod**. Mudah dipecah ke service terpisah jika trafik partner membesar. |
| **Database Utama** | **PostgreSQL** | Wajib untuk sistem wallet: mendukung ACID transaction dan row-level locking (`FOR UPDATE`) untuk cegah *double-spend*/*double-claim*. |
| **ORM** | **Prisma** atau **Drizzle ORM** | Type-safe query, migrasi skema jelas, mendukung raw SQL/interactive transactions untuk locking. |
| **Cache & Rate Limit** | **Redis** (Upstash / self-hosted) | Untuk rate limiting endpoint klaim voucher & Partner API, serta penyimpanan sementara OTP/idempotency lock. |
| **Autentikasi Web** | **Better Auth** (atau Auth.js) | Ringan, mendukung email/phone + session aman di PostgreSQL tanpa ketergantungan vendor mahal. |
| **Dokumentasi API** | **OpenAPI (Swagger) / Scalar** | Memudahkan tim teknis partner (seperti Telkomsel) membaca dan menguji integrasi API. |
| **Object Storage** | **Cloudflare R2** | Penyimpanan private untuk bukti pencairan & dokumen dengan *zero egress fee* dan *Signed URL*. |
| **WAF & Anti-Bot** | **Cloudflare WAF + Turnstile** | Melindungi endpoint publik (login, klaim voucher, withdraw) dari DDoS & *brute-force* sebelum menyentuh server. |
| **Deployment & Monitoring** | **Docker + VPS / Railway / Render** + **Sentry** | Kontrol penuh atas PostgreSQL & Redis dengan biaya awal rendah; Sentry untuk deteksi error real-time. |

---

## 9. Roadmap Implementasi (Bertahap)
1. **Fase 1 — Fondasi & Ledger (Minggu 1–2):** Setup repo, PostgreSQL + skema database, Auth user/admin, dan service wallet + ledger atomik (beserta unit test *concurrency*).
2. **Fase 2 — Partner API & Voucher Flow (Minggu 3–4):** Middleware HMAC + Idempotency + Rate Limit, endpoint generate/cek voucher, dan halaman Klaim Voucher di Web User.
3. **Fase 3 — Direct Transfer & Admin Panel (Minggu 5–6):** Endpoint inquiry & direct transfer, Admin Dashboard (kelola partner, kurs, revoke voucher, log transaksi), serta dokumentasi OpenAPI untuk partner.
4. **Fase 4 — Hardening & Integrasi Partner Pertama (Minggu 7+):** Sandbox environment untuk testing partner, load/concurrency testing, audit keamanan, dan persiapan *settlement* / pencairan dana.
