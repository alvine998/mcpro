# Midland Build Tracker API

API Express dan Sequelize untuk MySQL. Base URL lokal adalah `http://localhost:4000/api/v1`. Swagger UI tersedia di `/api/docs` dan spesifikasi OpenAPI 3.0 di `/api/openapi.json`. Status proses tersedia di `/health/live`, dengan pemeriksaan MySQL di `/health/ready`.

## Struktur kode

`src/routes` mendaftarkan method, path, skema validasi, hak akses, dan metadata OpenAPI. Handler di `src/controllers` membaca request tervalidasi dan menyusun respons. `src/services` memuat aturan dan transaksi yang dipakai lintas endpoint, termasuk publikasi progres dan sinkronisasi offline. Skema yang dipakai bersama ada di `src/validators`, autentikasi dan batas permintaan login ada di `src/middlewares`, dan model Sequelize ada di `src/models`.

## Pengembangan lokal

Siapkan Node.js 22+, MySQL 8.4+, database kosong, dan akun MySQL dengan akses ke database tersebut. FFmpeg dan FFprobe diperlukan untuk unggahan video. Isi kredensial database dan dua secret yang berbeda pada `.env`. Gunakan `openssl rand -hex 32` untuk membuat masing-masing secret.

```sh
cp .env.example .env
npm ci
npm run migrate
npm run seed
npm run dev
```

Seed inti memasang tujuh peran dan tujuh tahap konstruksi dengan bobot total 100%. Untuk database kosong, buat admin pertama dengan `ADMIN_NAME`, `ADMIN_EMAIL`, opsi `ADMIN_PASSWORD`, dan `npm run admin:create`. Login OTP memerlukan Resend. Login password internal memerlukan `AUTH_PASSWORD_ENABLED=true`. Untuk data uji, isi `DEMO_SEED=true` dan `DEMO_PASSWORD` pada environment lokal, lalu jalankan `npm run seed:demo`. Akun demo menggunakan email seperti `admin@midland.example`, `pm@midland.example`, dan `field_supervisor@midland.example`. Buyer masuk melalui OTP. Gunakan akun buyer dengan alamat email yang dapat Anda akses untuk mencoba login OTP secara manual.

## Cloudflare R2 dan Resend

- Isi `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, dan `R2_BUCKET_NAME` dengan kredensial S3 dari token R2 yang dibatasi ke bucket privat dan memiliki izin Object Read & Write. Gunakan `R2_JURISDICTION=default` untuk bucket biasa, atau pilih yurisdiksi `eu` atau `fedramp` sesuai bucket. API menyimpan object key dan melayani unduhan setelah memeriksa akses. [Autentikasi Cloudflare R2](https://developers.cloudflare.com/r2/api/tokens/)
- `R2_PUBLIC_URL` opsional. Isi dengan URL HTTPS dari **Custom Domains** atau **Public Development URL** di pengaturan bucket Cloudflare, misalnya `https://files.example.com`. Untuk bucket privat, biarkan kosong.
- Untuk berpindah dari penyimpanan lama, pertahankan object key saat menyalin berkas ke R2. `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, dan kredensial AWS lama dapat dipertahankan sementara untuk mengakses objek lama yang belum disalin. Pengembangan lokal tetap dapat memakai `LOCAL_STORAGE_DIR` saat R2 belum dikonfigurasi.
- Isi `RESEND_API_KEY` dengan kunci berkewenangan pengiriman dan `RESEND_FROM` dengan alamat dari domain yang telah diverifikasi. Contoh nilai pengirim ialah `Midland <notifications@example.com>`. Resend menangani OTP, undangan, pengumuman, dan laporan Owner. Pengiriman berulang dari antrean memakai idempotency key. [Pengiriman email Resend](https://resend.com/docs/api-reference/emails/send-email) · [Idempotensi Resend](https://resend.com/docs/dashboard/emails/idempotency-keys)

## Kontrak integrasi

- Semua ID menggunakan UUID string. Tanggal bisnis dikirim sebagai `YYYY-MM-DD` dalam zona waktu proyek. Timestamp dikirim dalam UTC ISO 8601. Zona proyek yang didukung adalah `Asia/Jakarta`, `Asia/Makassar`, dan `Asia/Jayapura`.
- Daftar mengembalikan `data: []` dengan `pagination: { page, limit, total, totalPages }` di envelope. Halaman dimulai dari 1. Batas default 25 dan maksimum 200. Web dapat menggunakan `search`, `sortBy`, dan `sortOrder`. Mobile menggabungkan halaman sesuai `totalPages`.
- Sesi Bearer berlaku 8 jam. `POST /auth/logout` mencabut sesi yang dipakai. Masuk ulang setelah sesi berakhir. OTP email berlaku 5 menit, bisa dipakai sekali, dan respons permintaan OTP berisi `data.accepted`. Peran dan akses proyek dimuat dari database. `projectIds: ["*"]` menunjukkan cakupan global Admin dan Owner.
- Buyer memuat unit, media, dokumen, pembayaran, tiket, kunjungan, dan notifikasi. Pengawas memuat unit tugas, media, notifikasi, laporan harian, dan defect. Akses langsung ke ID unit serta berkas mengikuti cakupan sesi.
- Geotag memakai `multipart/form-data` pada `POST /media/geotag`. Kirim `file`, `unitId`, `milestoneId`, `takenAt` dengan offset waktu, `latitude`, `longitude`, dan `mediaType`. Opsinya mencakup `caption`, `addressLabel`, `clientOfflineId`, dan `progressUpdateId`. Foto dikompresi dan diberi cap waktu serta koordinat. Video berdurasi maksimal 90 detik.
- Untuk unggahan sebelum pengajuan, simpan ID media dan teruskan sebagai `attachmentIds` pada payload progres. Untuk unggahan ke usulan yang masih menunggu PM, sertakan `progressUpdateId`. Progres dan lampirannya terbit dalam transaksi persetujuan yang sama.
- `POST /sync/batch` menerima hingga 100 item berisi `clientOfflineId`, `actionType`, dan `payload`. Simpan payload, kunci, dan file secara persisten di perangkat. Unggah file lebih dahulu dengan kunci unggah stabil, lalu kirim ID media sebagai lampiran. Gunakan kunci operasi terpisah dari kunci unggah. Server mengembalikan `synced` atau `failed` per item. Retry memakai kunci dan payload yang sama. Untuk defect offline, kirim juga `reportedDate`. `PATCH /field/defects/:id/status` menerima status tujuan eksplisit.
- `GET /media/:id/download`, unduhan dokumen, dan PDF termin memerlukan sesi yang berwenang. URL relatif pada DTO menggunakan origin API dengan header Bearer. Web dapat meneruskan unduhan melalui proxy sesi. Invoice dan bukti bayar diunggah melalui endpoint Finance dan ditampilkan pada pembayaran setelah file tersedia.
- Impor unit menerima header `code,clusterName,blockName,unitType,estimatedHandover,latitude,longitude`. `mode=preview` mengembalikan kesalahan per nomor baris. `mode=commit` memvalidasi ulang seluruh file dalam satu transaksi dan hanya menyimpan jika semua baris valid.
- Persetujuan revisi memerlukan komentar. Usulan dengan versi progres usang mengembalikan HTTP 409 saat disetujui. BAST disimpan sebagai PDF setelah persetujuan 100%, penyelesaian defect, dan konfirmasi melalui akun buyer.

Contoh sinkronisasi progres setelah file berada di server.

```json
{
  "items": [{
    "clientOfflineId": "device-operation-85",
    "actionType": "progress_update",
    "payload": {
      "unitId": "ba277347-9912-40d0-8182-970143c0b299",
      "milestoneId": "60171fa5-b083-4c56-8cce-74a8f525b2c9",
      "progressPercent": 40,
      "subItemIdsCompleted": [],
      "attachmentIds": ["47e2c422-f1fa-42f3-b131-37186546ee40"],
      "updateDate": "2026-12-10",
      "notes": "Pekerjaan pondasi"
    }
  }]
}
```

## Staging dan pengoperasian

- Untuk staging, siapkan `.env.staging`, MySQL, hostname `MCPRO_DOMAIN`, bucket R2 privat, kredensial Resend dan DNS untuk Caddy. `docker compose --env-file .env.staging -f compose.staging.yaml --profile tools run --rm migrate` menjalankan migrasi dan seed inti. Jalankan layanan dengan `docker compose --env-file .env.staging -f compose.staging.yaml up -d --build`. Gunakan `DB_SSL_CA` untuk koneksi MySQL TLS dan mount CA ke container bila diperlukan.
- Untuk deployment blue-green di VPS Docker, ingress trafik adalah Nginx eksternal di host. Siapkan DNS `MCPRO_WEB_DOMAIN` dan `MCPRO_API_DOMAIN` yang mengarah ke VPS. Compose hanya memublikasikan port loopback: `127.0.0.1:3081`/`4080` untuk slot blue dan `127.0.0.1:3082`/`4081` untuk slot green, sehingga upstream Nginx cukup menunjuk ke port sesuai slot aktif. Salin `.env.example` menjadi `.env.production`, lalu isi kredensial production, `CORS_ORIGINS` dengan origin web HTTPS, kedua domain, serta pengaturan database, R2 dan Resend yang valid. Pastikan MySQL dapat dijangkau dari jaringan container. Jalankan migrasi/seed terpisah sebelum rilis dengan `docker compose --env-file .env.production -f compose.blue-green.yaml --profile tools run --rm migrate`, lalu jalankan `./ops/deploy-blue-green.sh`. Skrip membangun dan menunggu health check slot candidate, mencatat slot aktif, lalu memberi waktu drain 30 detik untuk mengganti upstream Nginx ke port slot baru sebelum menghentikan slot lama. Atur `DRAIN_SECONDS` bila perlu. Pada deploy pertama slot blue akan dibuat; deploy selanjutnya bergantian antara blue dan green. Jangan jalankan compose blue-green dan `compose.staging.yaml` bersamaan pada host yang sama.
- Blue-green menghindari penghentian layanan saat mengganti aplikasi, tetapi migrasi database harus kompatibel dengan versi lama dan baru secara bersamaan (expand/contract). Jangan menghapus atau mengganti kolom yang masih dipakai versi aktif dalam migrasi yang sama. Script migrasi bersifat eksplisit dan tidak dijalankan otomatis oleh deploy. API dan web hanya dipublikasikan pada loopback host untuk Nginx eksternal. Web mengakses API pasangannya langsung melalui jaringan Docker.
- Simpan `JWT_SECRET`, `DATA_ENCRYPTION_KEY`, kredensial gateway, dan kunci pemulihan di secret manager. Nomor telepon dan token FCM disimpan dengan AES-256-GCM. Lindungi data lain dengan TLS, enkripsi volume MySQL dan kontrol akses bucket. Cloudflare R2 mengenkripsi data saat tersimpan secara otomatis. Unduhan melewati pengecekan akses API. CDN privat memerlukan konfigurasi edge terpisah.
- Untuk FCM, aktifkan `FIREBASE_ENABLED` dan sediakan kredensial Google Application Default Credentials. Gateway WhatsApp menerima JSON `{ to, message, document? }`, otorisasi Bearer, dan header `Idempotency-Key`. Isi `document` memuat `filename` dan `base64` untuk PDF mingguan. WhatsApp memerlukan nomor, preferensi aktif, dan persetujuan pengguna. Pengiriman ulang provider memanfaatkan identitas event dan tetap bergantung pada dukungan idempotensi provider.
- Job pengiriman memeriksa antrean tiap 5 detik. Evaluasi keterlambatan berjalan harian dengan ambang default 10 poin dan peringatan 14 hari sebelum target milestone. Jadwal laporan Owner memakai zona waktu yang dipilih pengguna. Pantau usia antrean, percobaan gagal, dan keberhasilan penerimaan pesan pada perangkat.
- Jadwalkan `ops/backup.sh` harian dengan file opsi MySQL berizin `0600`, sertifikat publik backup, dan direktori backup. Pindahkan hasil terenkripsi ke penyimpanan terpisah. `ops/restore.sh` memverifikasi arsip sebelum memulihkan ke database kosong. Uji pemulihan berkala, termasuk objek R2, serta ukur RPO dan RTO di lingkungan staging.
- Untuk menghubungkan web ke API lokal di port 4000 atau ke staging, atur `MCPRO_API_BASE_URL` sesuai [panduan web](../mcpro_web/README.md). Aplikasi mobile selalu memakai API produksi sesuai [panduan mobile](../mcpro_app/DOCUMENTATION.md#5-cara-menjalankan--integrasi-api).

## Verifikasi

```sh
npm run check
npm test
```

Untuk uji MySQL otomatis, gunakan database uji kosong dengan migrasi, seed inti, seed demo dan `MCPRO_INTEGRATION=1`. Suite menulis data uji. `MCPRO_VIDEO_TEST=1` mengaktifkan verifikasi video lewat FFmpeg. `MCPRO_LOAD_TEST=1` menambah fixture sintetis 20 proyek dan 3.000 unit. Workflow GitHub Actions menjalankan migrasi, seed dan uji integrasi database. Tinjau [status implementasi dan pilot](TODO_API.md) sebelum aktivasi staging.
