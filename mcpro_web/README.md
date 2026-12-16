# Midland Build Tracker Web

Dashboard progres pembangunan untuk Admin, Project Manager, Marketing, Finance, dan Owner.

## Jalankan lokal

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000). Dashboard memakai `mcpro_api` yang dideploy di `https://mcpro-api.alvineitsolutions.com/api/v1` secara default (`MCPRO_API_BASE_URL` di `.env.local`, diteruskan proxy server-side `/api/v1`). Untuk API lokal, jalankan [API dan migrasi MySQL](../mcpro_api/README.md) atau gunakan `./run.sh` dari root repositori setelah database siap, lalu atur `MCPRO_API_BASE_URL=http://127.0.0.1:4000/api/v1`. Masuk menggunakan OTP dari email akun terdaftar. Untuk login password internal di lingkungan lokal, aktifkan `MCPRO_PASSWORD_LOGIN=true` di web dan `AUTH_PASSWORD_ENABLED=true` di API.

Jalankan `MCPRO_DEMO=true npm run dev` untuk mode demo dengan akun `midland.demo` dan OTP `123456`. Mode demo menyimpan perubahan selama proses Next.js berjalan. Akun, proyek, tahapan, foto ilustrasi, dan antrian verifikasi sudah tersedia. Unduhan Excel/PDF dapat dibuka dengan aplikasi biasa. Undangan, siaran, dan jadwal tersimpan sebagai data simulasi pengiriman.

## Integrasi REST API

Atur variabel server berikut sebelum menjalankan aplikasi di staging atau production. Untuk lokal, salin [.env.example](.env.example) ke `.env.local` lalu sesuaikan `MCPRO_API_BASE_URL`.

| Variabel | Nilai |
| --- | --- |
| `MCPRO_API_BASE_URL` | URL lengkap API yang diakhiri `/api/v1`, misalnya `https://mcpro-api.alvineitsolutions.com/api/v1`. Deployment Docker blue-green memakai `http://api-blue:4000/api/v1` atau `http://api-green:4000/api/v1` sesuai slot, langsung melalui jaringan Docker — lihat `compose.blue-green.yaml` di `mcpro_api`. |
| `MCPRO_WEB_ORIGIN` | Origin publik untuk URL kanonis, gambar pratinjau, sitemap, pemeriksaan origin dan cookie sesi. Tetapkan saat build dan runtime. Jika domain berubah, build ulang web. |
| `MCPRO_PASSWORD_LOGIN` | `true` jika endpoint login internal tersedia. Default menggunakan OTP email. |
| `MCPRO_DEMO` | Set `true` untuk mode demo lokal. Default memakai REST API. |

Browser memanggil `/api/v1` pada origin dashboard. Next.js menyimpan token di cookie HttpOnly dan meneruskannya sebagai Bearer ke REST API. Backend mengembalikan peran serta cakupan dari `GET /users/me` dan menerapkan otorisasi setiap operasi. Logout mencabut sesi API dan menghapus cookie web. Finance dapat membuat dan memperbarui termin serta mengunggah PDF invoice dan bukti bayar dari menu Termin.

Daftar menerima `page`, `limit`, `search`, `sortBy`, `sortOrder`, dan filter tiap modul. Respons daftar memakai `data: []` serta `pagination: { page, limit, total, totalPages }`. Tipe dasar tersedia di [lib/models.ts](lib/models.ts). Rute dan contoh implementasi demo untuk modul yang membutuhkan kesepakatan tambahan tersedia di bawah.

- Manajemen pengguna, baseline, impor pratinjau/konfirmasi, template, dan assignment unit/blok. [Demo Admin](features/admin/demo.ts)
- Riwayat unit, keputusan PM, kanal siaran, tiket, kunjungan, termin, dokumen, dan file laporan. [Demo operasi](features/operations/demo.ts) · [Akses dan filter inti](lib/demo/core.ts)
- KPI, ranking, heatmap, S-curve, jadwal PDF, dan eskalasi. [Demo Owner](features/owner/demo.ts)

## Build dan penerimaan

```sh
npm run lint
npx tsc --noEmit
npm run build
npm run start
```

Untuk produksi Docker, image dibuat dari Dockerfile multi-stage dan memakai output standalone Next.js. Compose blue-green bersama API berada di [compose.blue-green.yaml](../mcpro_api/compose.blue-green.yaml); deployment dan konfigurasi domain dijelaskan di [panduan operasi API](../mcpro_api/README.md#staging-dan-pengoperasian). Container web menerima URL API internal langsung dari container API pasangannya pada jaringan Docker. Di host, Nginx eksternal mengakses web dan API melalui port loopback yang dipublikasikan compose (`127.0.0.1:3081`/`4080` untuk blue, `3082`/`4081` untuk green).

Untuk VPS Jakarta non-Docker, jalankan Node.js 22 sebagai layanan dan tempatkan reverse proxy HTTPS di depan Next.js. Konfigurasikan origin dashboard, URL API, pengalihan HTTP ke HTTPS, batas ukuran unggahan, serta health monitoring. Konfirmasi cookie terlihat sebagai HttpOnly dan Secure di origin HTTPS.

Uji pilot dengan akun dan proyek staging bersama aplikasi lapangan dan Buyer. Periksa alur baseline, unggah, revisi, persetujuan, publikasi foto, notifikasi, audit, dan angka laporan. Uji target 4G dengan 20 proyek serta 3.000 unit, lalu validasi Chrome, Edge, Safari, dan Firefox pada desktop dan tablet sebelum UAT.
