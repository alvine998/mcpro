# Midland Build Tracker Web

Dashboard progres pembangunan untuk Admin, Project Manager, Marketing, Finance, dan Owner.

## Jalankan lokal

```sh
npm ci
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000). Pilih peran di halaman masuk, kirim OTP, lalu gunakan kode **123456**. Akun demo memakai domain `midland.demo`. Admin dan Owner dapat melihat seluruh proyek. PM, Marketing, dan Finance memakai cakupan proyek berbeda untuk pengujian akses.

Mode demo menyimpan perubahan selama proses Next.js berjalan. Akun, proyek, tahapan, foto ilustrasi, dan antrian verifikasi sudah tersedia. Unduhan Excel/PDF dapat dibuka dengan aplikasi biasa. Undangan, siaran, dan jadwal tersimpan sebagai data simulasi pengiriman.

## Integrasi REST API

Atur variabel server berikut sebelum menjalankan aplikasi di staging atau production.

| Variabel | Nilai |
| --- | --- |
| `MCPRO_API_BASE_URL` | URL lengkap API yang diakhiri `/api/v1`, misalnya `https://api-staging.example.com/api/v1`. |
| `MCPRO_WEB_ORIGIN` | Origin HTTPS dashboard untuk pemeriksaan origin dan cookie sesi, misalnya `https://staging.example.com`. |
| `MCPRO_PASSWORD_LOGIN` | `true` jika endpoint login internal tersedia. Default menggunakan OTP email. |
| `MCPRO_DEMO` | Gunakan `false` di staging dan production. Default aktif pada pengembangan lokal yang belum memiliki URL API. |

Browser memanggil `/api/v1` pada origin dashboard. Next.js menyimpan token di cookie HttpOnly dan meneruskannya sebagai Bearer ke REST API. Backend mengembalikan peran serta cakupan dari `GET /users/me` dan menerapkan otorisasi setiap operasi. Logout menghapus cookie web. Pencabutan token di backend memerlukan kontrak logout dari layanan autentikasi.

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

Untuk VPS Jakarta, jalankan Node.js 22 sebagai layanan dan tempatkan reverse proxy HTTPS di depan Next.js. Konfigurasikan origin dashboard, URL API, pengalihan HTTP ke HTTPS, batas ukuran unggahan, serta health monitoring. Konfirmasi cookie terlihat sebagai HttpOnly dan Secure di origin HTTPS.

Uji pilot dengan akun dan proyek staging bersama aplikasi lapangan dan Buyer. Periksa alur baseline, unggah, revisi, persetujuan, publikasi foto, notifikasi, audit, dan angka laporan. Uji target 4G dengan 20 proyek serta 3.000 unit, lalu validasi Chrome, Edge, Safari, dan Firefox pada desktop dan tablet sebelum UAT.
