# Panduan Deploy Nayaka Exchange Point ke VPS (Docker + Nginx)

Target akses:
- `http://110.232.92.134:3019`
- `http://dev.nayakacloud.com:3019` (pastikan DNS A record `dev.nayakacloud.com` sudah mengarah ke `110.232.92.134`)

Arsitektur Container (`docker-compose.yml`):
- `nginx` (port `3019:3019`): reverse proxy publik ke `web` (`/`) dan `api` (`/api/`, `/health`).
- `web` (Next.js, port internal `3000`)
- `api` (Hono, port internal `4000`)
- `db` (PostgreSQL 16, port internal `5432`, volume `pgdata`)

---

## 1. Push Perubahan ke GitHub (dari Komputer Lokal)

```bash
git add .
git commit -m "chore: add Docker and Nginx setup for port 3019"
git push origin main
```

---

## 2. Persiapan VPS

Login ke VPS via SSH, lalu pastikan **Docker**, **Docker Compose**, dan **Git** sudah terpasang, dan port `3019` terbuka di firewall:

```bash
sudo ufw allow 3019/tcp
```

---

## 3. Clone & Konfigurasi `.env` di VPS

```bash
cd /var/www
git clone https://github.com/miftarzl/Nayaka-Exchange-Points.git
cd Nayaka-Exchange-Points
```

Buat file `apps/api/.env` dari template:
```bash
cp apps/api/.env.example apps/api/.env
nano apps/api/.env
```

Pastikan variabel berikut terisi dengan benar:
```env
PORT="4000"
WEB_ORIGIN="http://110.232.92.134:3019,http://dev.nayakacloud.com:3019"
# WAJIB "false" selama diakses lewat http:// (tanpa SSL/HTTPS) agar cookie login tidak ditolak browser!
COOKIE_SECURE="false"

# Untuk PostgreSQL lokal di Docker, host "db" sesuai nama service.
# Untuk Supabase, ganti dengan connection string PostgreSQL dari Dashboard > Connect.
DATABASE_URL="postgres://postgres:postgres@db:5432/nayaka_exchange"

# SMTP untuk pengiriman OTP (wajib diisi di server; jangan commit apps/api/.env)
MAIL_HOST="smtp.gmail.com"
MAIL_PORT="465"
MAIL_USER="alamat-pengirim@gmail.com"
MAIL_PASS="app-password-email"
MAIL_DEV_MODE="false"

AUTH_SECRET="isi-dengan-string-acak-minimal-32-karakter"
BANK_ENCRYPTION_KEY="isi-dengan-string-acak-minimal-32-karakter"
```
Untuk Gmail, gunakan **App Password**, bukan password login Gmail. `apps/api/.env` tidak dikirim lewat Git; isi kredensial SMTP langsung di VPS sebelum menjalankan container. `DATABASE_URL` Supabase juga harus diatur langsung di file ini pada VPS, bukan di-commit atau di-pull dari Git.
*(Jika mengubah password PostgreSQL, samakan juga `POSTGRES_PASSWORD` di `.env` root untuk `docker-compose.yml` dan di `DATABASE_URL`.)*

---

## 4. Build, Jalankan Container, & Migrasi Database

Build dan jalankan semua container:
```bash
docker compose up -d --build
```

Untuk instalasi baru dengan PostgreSQL lokal, push schema dan buat akun seed:
```bash
docker compose exec api npm run db:push
docker compose exec api npm run db:seed
```

### Memindahkan database yang sudah berisi data ke Supabase

Jangan sekadar mengganti `DATABASE_URL`: database Supabase yang kosong belum berisi akun, wallet, transaksi, atau schema Nayaka. Lakukan cutover dalam maintenance window agar tidak ada transaksi baru saat backup:

1. Pastikan backup PostgreSQL lama tersedia dan dapat dibaca. Contoh membuat dump dari service `db`:
   ```bash
   docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-acl' > nayaka-before-supabase.sql
   ```
2. Dari Supabase Dashboard, buka **Connect** dan salin URI PostgreSQL. Untuk VPS IPv4-only pilih **Session pooler**; gunakan **Direct connection** jika VPS mendukung IPv6 atau IPv4 add-on. Jangan gunakan Transaction pooler untuk API Nayaka yang berjalan terus-menerus. Simpan URI dan password hanya di tempat aman.
3. Pulihkan dump ke database Supabase yang masih kosong menggunakan `psql` dari host/VPS atau image PostgreSQL. Pastikan restore selesai tanpa error sebelum mengalihkan aplikasi. Validasi jumlah akun dan total saldo wallet di database lama dan Supabase.
4. Di VPS, ubah `DATABASE_URL` pada `apps/api/.env` menjadi URI Supabase, lalu jalankan:
   ```bash
   docker compose up -d --force-recreate api
   ```
5. Verifikasi login, saldo, transaksi, dan endpoint health. Pertahankan database/backup lama sampai seluruh pemeriksaan berhasil dan rollback tidak lagi diperlukan.

Dump penuh membawa schema sekaligus data, jadi **jangan jalankan `db:push` atau `db:seed` sebagai bagian cutover ini**. File `apps/api/.env` diabaikan Git; `git pull` tidak akan memperbarui secret atau `DATABASE_URL` pada VPS.

Cek status & log:
```bash
docker compose ps
docker compose logs -f
```

Aplikasi sekarang bisa diakses di:
- `http://110.232.92.134:3019`
- `http://dev.nayakacloud.com:3019`

## Integrasi Partner Ticketing

Ticketing mengharuskan URL partner menggunakan HTTPS karena API key dan HMAC signature dikirim pada request. Pasang TLS pada domain terlebih dahulu, lalu gunakan endpoint:

```text
https://<domain>/api/v1/partner/vouchers
https://<domain>/api/v1/partner/transfers
```

Kedua endpoint mendukung tes koneksi bertanda tangan melalui `HEAD`; respons HTTP 204 berarti API key dan HMAC Secret valid. Jangan gunakan URL HTTP publik untuk integrasi ini.

---

## 5. Catatan Jika Menggunakan Nginx di Host VPS (Opsional)

Jika Anda sudah menjalankan Nginx **di luar Docker** (langsung di host VPS untuk domain/SSL port 80/443), cukup arahkan `proxy_pass` di Nginx host ke `http://127.0.0.1:3019` (atau ubah `ports` di `docker-compose.yml` menjadi `"127.0.0.1:3019:3019"`). Jika nanti sudah pakai HTTPS (`https://dev.nayakacloud.com`), ubah `COOKIE_SECURE="true"` dan tambahkan `https://dev.nayakacloud.com` di `WEB_ORIGIN` pada `apps/api/.env`, lalu jalankan:
```bash
docker compose up -d --force-recreate api
```

---

## 6. Update Aplikasi dari GitHub

```bash
cd /var/www/Nayaka-Exchange-Points
git pull origin main
docker compose up -d --build
docker compose exec api npm run db:push
```
