# TODO — Midland Build Tracker REST API (`mcpro_api`)

Rencana backend **Midland Build Tracker** menggunakan **Express.js, MySQL2, dan Sequelize ORM**. Prioritas fitur mengikuti bagian 7 PRD, dengan alur pilot di bagian 11 dan kriteria penerimaan di bagian 13. [PRD Midland Build Tracker v1.0](../PRD%20Midland%20Build%20Tracker%20V.1.0.pdf)

## Status & Urutan Pengerjaan

Per 10 Desember 2026, backend Express/MySQL menyertakan rute MVP, fase 2, dan modul kunjungan serta agregat penjualan. Panduan menjalankan, konfigurasi provider dan kontrak klien ada di [README API](README.md). Swagger tersedia di `/api/docs`. Aplikasi mobile masih menggunakan mode demo. Integrasi aplikasi, penyiapan staging, dan penerimaan pilot tercatat di bawah.

| Prioritas PRD | Urutan pengerjaan |
| --- | --- |
| M · MVP | Fondasi API, autentikasi dan cakupan akses → master data, template dan baseline → input lapangan, media dan sinkronisasi → verifikasi PM, publikasi buyer dan notifikasi → dashboard Owner, eskalasi dan ekspor. |
| S · Fase 2 | Dokumen, tiket/defect, termin, BAST digital, laporan harian, update massal, site plan, S-curve dan laporan mingguan otomatis. |
| C · Opsional | Kunjungan lokasi, biometrik/PIN di aplikasi, dan korelasi penjualan dengan progres. |

---

## 1. Tech Stack & Dependencies

- **Runtime & Framework**: Node.js `>= 22`, Express.js `5.x`, TypeScript atau JavaScript modular.
- **Database & ORM**: `mysql2`, `sequelize`, `sequelize-cli` (migrations & seeders).
- **Keamanan & Autentikasi**: `jsonwebtoken`, `bcryptjs`, `helmet`, `cors`, `express-rate-limit` (rate-limit OTP ketat sesuai PRD Bagian 8).
- **Validasi**: `zod` atau `joi` untuk validasi request body/query/params.
- **Media & Dokumen**: `multer`, `@aws-sdk/client-s3` (Cloudflare R2 melalui API kompatibel S3), `sharp` (kompresi foto otomatis & verifikasi watermark).
- **Notifikasi & Laporan**: Resend Email API (OTP, undangan, pengumuman, dan laporan mingguan), `firebase-admin` (FCM Push Notification), WhatsApp Gateway API, `pdfkit` / `puppeteer` (PDF report), `exceljs` (ekspor & impor Excel/CSV).
- **Scheduler**: `node-cron` untuk pemeriksaan keterlambatan dan laporan mingguan Owner. Pengiriman notifikasi progres berjalan saat update disetujui.
- **Logging**: `winston` / `pino` + `morgan`.

- [x] Inisialisasi `package.json`, server Express, `.env.example`, koneksi MySQL, endpoint health check, serta perintah migrasi, seed, dan pengujian.

---

## 2. Struktur Folder Backend (`mcpro_api`)

```text
mcpro_api/
├── src/
│   ├── config/
│   │   ├── database.js          # Koneksi Sequelize + mysql2 pool
│   │   ├── env.js               # Validasi environment variables
│   │   └── storage.js           # Konfigurasi bucket privat Cloudflare R2
│   ├── models/                  # Sequelize models + associations (index.js)
│   ├── migrations/              # Sequelize CLI migrations
│   ├── seeders/                 # Seed peran, template 7 tahap, data demo
│   ├── middlewares/
│   │   ├── authMiddleware.js    # Verifikasi JWT Bearer token
│   │   ├── rbacMiddleware.js    # Cek role & hak akses per proyek/unit
│   │   ├── auditMiddleware.js   # Pencatatan otomatis ke tabel AuditLogs
│   │   ├── rateLimiter.js       # Rate limit khusus endpoint OTP & login
│   │   └── errorHandler.js      # Format respons standar { success, message, toastType, data }
│   ├── controllers/             # Handler per domain (auth, units, milestones, media, tickets, dll.)
│   ├── services/                # Business logic (kalkulasi bobot progres, S-curve, sync offline)
│   ├── routes/                  # Versioning /api/v1/*
│   ├── jobs/                    # Pemeriksaan keterlambatan dan laporan mingguan
│   └── app.js & server.js
└── .env.example
```

---

## 3. Skema Database & Sequelize Models

Buat migrasi dan model Sequelize dengan relasi `hasMany`, `belongsTo`, dan `belongsToMany`.

- [x] `Role` (`id`, `code`: buyer | field_supervisor | pm | marketing | admin | finance | owner, `name`)
- [x] `User` (`id`, `role_id`, `name`, `email`, `phone`, `password_hash`, `otp_code_hash`, `otp_expires_at`, `biometric_enabled`, `wa_notif`, `push_notif`, `fcm_token`, `is_active`)
- [x] `Project` (`id`, `code`, `name`, `address`, `latitude`, `longitude`, `total_units`)
- [x] `ClusterBlock` (`id`, `project_id`, `cluster_name`, `block_name`, `siteplan_svg_ref`)
- [x] `UnitType` (`id`, `project_id`, `name`, `land_area_m2`, `building_area_m2`, `specs_json`)
- [x] `Unit` (`id`, `project_id`, `cluster_block_id`, `unit_type_id`, `code`, `supervisor_id`, `contractor_name`, `marketing_id`, `overall_progress`, `planned_progress`, `estimated_handover`, `schedule_status`, `delay_days`, `latitude`, `longitude`, `bast_signed_at`, `bast_number`)
- [x] `Buyer` & `UnitBuyer` (relasi many-to-many untuk kepemilikan unit dan pembatasan cakupan akses buyer)
- [x] `MilestoneTemplate` & `MilestoneTemplateItem` (7 tahapan konstruksi default dengan total bobot 100%)
- [x] `Milestone` (`id`, `unit_id`, `order_no`, `name`, `weight_percent`, `progress_percent`, `status`, `approval_status`, `planned_start`, `planned_end`, `actual_end`, `sub_items_json`)
- [x] `ProgressUpdate` (`id`, `unit_id`, `milestone_id`, `submitted_by`, `progress_percent`, `sub_items_json`, `notes`, `update_date`, `client_offline_id`, `approval_status`)
- [x] `Approval` (`id`, `progress_update_id`, `reviewed_by_pm_id`, `decision`: approved | revision, `comment`, `reviewed_at`)
- [x] `MediaFile` (`id`, `unit_id`, `milestone_id`, `progress_update_id`, `media_type`, `storage_url`, `caption`, `taken_at`, `latitude`, `longitude`, `address_label`, `uploaded_by`, `approval_status`)
- [x] `Document` (`id`, `unit_id`, `project_id`, `category`: SPR | PPJB | Denah | PBG | Sertifikat | BAST, `title`, `file_url`, `file_size`, `verified`)
- [x] `PaymentTermin` (`id`, `unit_id`, `termin_number`, `label`, `due_date`, `amount`, `status`, `linked_milestone`)
- [x] `Ticket` / `Defect` (`id`, `ticket_code`, `unit_id`, `type`: complaint | defect, `category`, `area`, `title`, `description`, `severity`, `priority`, `status`, `target_date`, `assigned_to`, `photo_url`, `latitude`, `longitude`, `last_reply`)
- [x] `SiteVisitRequest` (`id`, `unit_id`, `buyer_id`, `visit_date`, `time_slot`, `visitor_count`, `notes`, `status`)
- [x] `DailyFieldReport` (`id`, `project_id`, `cluster_name`, `report_date`, `weather`, `worker_count`, `active_units_count`, `obstacles`, `notes`, `submitted_by`)
- [x] `Announcement`, `Notification`, dan `AuditLog` (`actor_id`, `action`, `entity_name`, `entity_id`, `before_json`, `after_json`, `ip_address`, `created_at`)
- [x] Relasi keanggotaan user per proyek dan penugasan unit. Tambahkan constraint unik untuk pasangan buyer–unit, pengiriman ulang operasi offline, dan keputusan atas update progres.
- [x] Simpan baseline dan riwayat progres yang disetujui agar laporan dapat membandingkan rencana dengan aktual pada periode yang sama. Simpan hasil pengiriman notifikasi untuk retry tanpa duplikasi.

---

## 4. Kontrak Endpoint REST API (`/api/v1`)

Respons JSON memakai format berikut agar `mcpro_app` dan `mcpro_web` dapat membaca status dan pesan secara konsisten. Ekspor dan unduhan berkas mengikuti tipe konten masing-masing.

```json
{
  "success": true,
  "message": "Progres unit berhasil dikirim ke antrian verifikasi PM.",
  "toastType": "success",
  "data": {},
  "timestamp": "2026-12-09T13:30:00.000Z"
}
```

- [x] Dokumentasikan base URL `/api/v1`, kode HTTP, envelope error, nilai `toastType`, dan contoh operasi di OpenAPI.
- [ ] Alihkan base URL mobile dari `/v1` ke `/api/v1` saat integrasi.
- [x] Pertahankan daftar dalam `data` berbentuk array dengan metadata `pagination`, filter, dan urutan untuk web.
- [ ] Hubungkan pagination ke pemuatan daftar mobile.
- [x] Petakan field basis data ke DTO camelCase yang dipakai klien. Dokumentasikan format ID, tanggal jadwal/kunjungan, timestamp UTC dan zona waktu proyek untuk tampilan, beserta nilai status di [model mobile](../mcpro_app/src/types/models.ts).

### A. Autentikasi & Profil

- [x] `POST /auth/request-otp` — Kirim OTP email melalui Resend dengan batas permintaan, masa berlaku, dan respons tanpa kode OTP atau `otpHint` demo.
- [x] `POST /auth/verify-otp` — Verifikasi `{ email, otpCode }`, batasi percobaan, konsumsi OTP sekali pakai, lalu kembalikan `data: { user, token }`. Validasi pilihan `role` mobile terhadap akun, dan tentukan peran serta proyek yang diizinkan dari data server.
- [x] `POST /auth/login-internal` — Login email & password opsional untuk tim internal/web.
- [x] `GET /users/me` & `PUT /users/me` — Ambil profil dan izinkan perubahan nomor HP serta preferensi sesuai kebijakan akun. Kelola token perangkat untuk FCM.
- [x] Tetapkan sesi aktif 8 jam dengan logout yang mencabut token saat ini.
- [ ] Atur pemuatan daftar mobile berdasarkan peran.

### B. Master Data (Admin)

- [x] `CRUD /projects`, `/clusters`, `/unit-types`, `/units` — Batasi mutasi ke peran yang berwenang dan sediakan daftar/detail bagi peran lain sesuai cakupan aksesnya.
- [x] `POST /units/import` — Validasi pratinjau dan konfirmasi impor Excel/CSV (`exceljs`). Kembalikan nomor baris dan alasan untuk data yang perlu diperbaiki.
- [x] `CRUD /milestone-templates` + `POST /milestone-templates/:id/duplicate`
- [x] Validasi bobot template tepat 100% dan seed tujuh tahap default sesuai PRD Bagian 6.
- [x] `POST /units/:id/assign` — Penugasan pengawas/kontraktor, mapping buyer, dan undangan email/WhatsApp.
- [x] Sediakan endpoint pengelolaan user, peran, dan cakupan proyek untuk Admin. Sediakan endpoint baseline per milestone untuk satu unit atau batch per blok (FR-M6). Tetapkan rute dan payload di OpenAPI sebelum integrasi web.

### C. Progres, Verifikasi PM & Sinkronisasi Offline

- [x] `GET /units` & `GET /units/:id` — Terapkan cakupan dari sesi dan relasi di database. Buyer melihat unit yang dimiliki, pengawas melihat unit yang ditugaskan, PM melihat proyek yang ditangani, dan Owner melihat portofolio. Dukung pencarian serta filter proyek, cluster/blok, status, kontraktor, pengawas, dan tanggal sesuai peran.
- [x] `POST /units/:unitId/milestones/:milestoneId/progress` — Validasi checklist, persentase, tanggal dan penugasan. Simpan usulan sebagai `pending_pm` dan pertahankan progres terakhir yang sudah disetujui pada respons buyer.
- [x] `POST /units/bulk-progress` (S) — Proses update massal lewat ID proyek/blok dan periksa izin setiap unit. Catat hasil per unit untuk ditinjau PM.
- [x] `POST /sync/batch` menerima payload mutasi dan referensi lampiran, mengulang operasi secara idempoten, dan melaporkan hasil serta ID per item.
- [ ] Simpan payload dan file di perangkat serta aktifkan sinkronisasi otomatis setelah koneksi pulih.
- [x] `GET /approvals/pending` & `POST /approvals/:updateId/decision` — Tampilkan detail usulan dan media. Simpan keputusan `approved` atau `revision`, wajibkan komentar untuk revisi, dan tangani keputusan berulang serta konflik dengan versi progres terbaru. Saat disetujui, hitung progres berbobot dan publikasikan progres serta media terkait secara konsisten, catat audit, lalu kirim notifikasi buyer dengan target < 1 menit.

### D. Media Bergeotag, Dokumen, Tiket, Kunjungan & Serah Terima

- [x] `GET /media` dan `POST /media/geotag` mendukung unggahan foto/video dengan cap waktu dan GPS, penyimpanan privat Cloudflare R2, unduhan terautentikasi, serta galeri terurut dan tersaring untuk buyer.
- [ ] Hubungkan kamera/GPS perangkat dan CDN privat pada lingkungan tujuan.
- [x] `GET /documents`, `POST /documents`, `GET /payments` (S) — Dokumen per proyek/unit mencakup unggah, verifikasi, arsip, dan unduhan sesuai akses. Tampilkan jadwal/status termin buyer serta progres tervalidasi untuk Finance.
- [x] `GET /tickets`, `POST /tickets`, `PATCH /tickets/:id` (S) — Pengajuan dengan foto, penugasan PIC, balasan, status, dan pelacakan SLA.
- [x] `GET /site-visits`, `POST /site-visits`, `PATCH /site-visits/:id` (C) — Permintaan buyer dan konfirmasi Marketing/PM.
- [x] `POST /units/:unitId/handover` (S) — Validasi kesiapan serah terima, catat konfirmasi buyer, dan terbitkan BAST digital.

### E. Modul Lapangan Lanjutan

- [x] `GET /field/daily-reports` & `POST /field/daily-reports` (S) — Validasi proyek/blok dengan ID dan cakupan pengawas.
- [x] `GET /field/defects`, `POST /field/defects`, `PATCH /field/defects/:id/status` (S) menyertakan foto dan status tujuan eksplisit.
- [ ] Kirim status tujuan dari mobile.

### F. Dashboard Owner, Pengumuman & Laporan

- [x] `GET /owner/portfolio-summary` — KPI portofolio (FR-O1).
- [x] `GET /owner/s-curve/:projectId` (S) — Data rencana vs aktual mingguan (FR-O3).
- [x] `GET /owner/delayed-units` — Daftar unit & kontraktor terlambat (FR-O4).
- [x] Layani drill-down Owner melalui proyek, cluster/blok, unit, galeri dan riwayat (FR-O8). Sediakan data site plan/heatmap (FR-O2, S), unduh laporan mingguan (FR-O5, S) dan agregat penjualan vs progres (FR-O7, C).
- [x] `POST /announcements` — Kirim pengumuman ke semua buyer yang boleh dijangkau pengirim, atau filter audiens berdasarkan proyek, cluster/blok, atau unit (FR-P3).
- [x] `GET /notifications` & `POST /notifications/read-all` — Kotak masuk dan status baca per user, termasuk eskalasi PM/Owner (FR-O6).
- [x] `GET /reports/export?format=excel|pdf` — Ekspor laporan progres (FR-P7).
- [x] `GET /audit-logs` — Riwayat audit sistem (FR-A4).

---

## 5. Background Jobs, Keamanan & Kepatuhan (PRD Bagian 8)

- [x] Jalankan deteksi dan eskalasi harian memakai ambang awal 10 poin, jendela peringatan 14 hari, dan laporan SLA komplain. Ambang dapat dikonfigurasi.
- [x] **Laporan mingguan Owner (S)**. Buat ringkasan PDF otomatis dan kirim via email/WhatsApp sesuai jadwal dengan zona waktu yang disepakati.
- [x] Siapkan TLS di konfigurasi staging, enkripsi nomor telepon/token FCM, persetujuan penggunaan WhatsApp, RBAC, dan audit.
- [ ] Aktifkan dan verifikasi kontrol TLS, enkripsi infrastruktur, serta kebijakan UU PDP pada lingkungan tujuan.
- [x] Sediakan Compose staging, workflow CI, backup MySQL terenkripsi dan skrip pemulihan.
- [ ] Provision staging dan jalankan jadwal backup, pemulihan, pengujian media, dan pengukuran SLA/RPO/RTO di lingkungan tujuan.
- [x] Publikasikan OpenAPI 3.0 melalui Swagger UI di `/api/docs`.

## 6. Kriteria Penerimaan Pilot

Uji integrasi API mencakup OTP, cakupan peran, retry yang berjalan bersamaan, isolasi buyer, publikasi PM, unggah foto/video, ekspor, BAST, eskalasi, dan pengiriman laporan dengan transport pengujian. Fixture lokal memuat 20 proyek tambahan dan 3.000 unit. Backup terenkripsi dipulihkan ke database uji terpisah.


- [ ] Uji dengan Admin, Pengawas Lapangan, PM, Buyer dan Owner pada satu proyek. Pengawas dapat mengirim progres satu unit dengan foto bergeotag dalam < 2 menit.
- [ ] Uji putus koneksi, restart aplikasi dan percobaan ulang. Saat koneksi pulih, perubahan dan lampiran tersinkron otomatis tanpa hilang atau tercatat ganda.
- [x] Uji isolasi buyer pada tingkat API dengan akun berbeda dan akses langsung ke ID unit, media, riwayat serta dokumen. Progres dan foto baru muncul setelah PM menyetujui.
- [ ] Ukur waktu dari persetujuan PM ke penerimaan notifikasi buyer (< 1 menit). Cocokkan ringkasan Owner, daftar unit terlambat, ekspor dan audit dengan data sumber.
- [ ] Tuntaskan temuan kritis/major sebelum persetujuan UAT.
