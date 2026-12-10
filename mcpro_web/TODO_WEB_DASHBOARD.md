# TODO — Midland Build Tracker Web Admin & Owner Dashboard (`mcpro_web`)

Rencana pengembangan **Web Admin & Dashboard Owner** menggunakan **Next.js App Router** berdasarkan bagian 7, 10, 11, dan 13 PRD. [PRD Midland Build Tracker v1.0](../PRD%20Midland%20Build%20Tracker%20V.1.0.pdf)

## Status & Urutan Pengerjaan

Antarmuka web dan alur demo untuk Admin, PM, Marketing, Finance, dan Owner tersedia. Tanda centang pada Bagian 1–4 menunjukkan fitur web telah tersedia dengan kontrak API yang direncanakan dan data demo yang dapat diubah. Verifikasi end-to-end dengan REST API, aplikasi mobile, layanan pengiriman, dan infrastruktur staging tetap tercantum di Bagian 5. [Panduan menjalankan web](README.md) · [TODO REST API](../mcpro_api/TODO_API.md)

Label **M** berarti wajib MVP, **S** berarti Fase 2, dan **C** berarti opsional sesuai MoSCoW PRD. Untuk pilot satu proyek, kerjakan fondasi dan login → master data dan baseline → dashboard proyek, detail unit dan verifikasi PM → pengumuman, ekspor dan dashboard Owner.

---

## 1. Fondasi & Arsitektur Frontend

- [x] **Konfigurasi Design System Glassmorphism (M)**
  - [x] Terapkan tema arsitektural Midland Properti (Midnight Navy `#081424`, Champagne Gold `#D4A853`, Slate Teal `#2DD4BF`, glass cards dengan `backdrop-filter: blur()`).
  - [x] Siapkan layout responsif untuk desktop dan tablet, dengan sidebar yang dapat diciutkan, topbar, dan menu sesuai peran.
  - [x] Terapkan aturan UI: **placeholder pada input yang mendukungnya** dengan label eksplisit, petunjuk untuk pilihan dan unggahan, serta **Select Date Picker** untuk seluruh input tanggal.
  - [x] Gunakan Bahasa Indonesia, format Rupiah dan tanggal Indonesia, serta zona waktu proyek (WIB/WITA/WIT).
- [x] **Integrasi HTTP & Notifikasi (M)**
  - [x] Siapkan klien `axios` (rencana `lib/apiClient.ts`, mengikuti struktur proyek saat ini). Konfigurasikan base URL `/api/v1` per lingkungan dan teruskan JWT Bearer sesuai desain sesi.
  - [x] Gunakan `react-hot-toast` untuk umpan balik tindakan dari `message` dan `toastType` API (`success`, `warning`, `error`, `info`). Tampilkan status memuat, kosong, dan gagal pada daftar.
  - [x] Hubungkan pagination, pencarian, urutan, dan filter tabel ke kontrak API. Sepakati DTO dan fixture pengembangan dengan API sebelum integrasi.
- [x] **Autentikasi, Profil & RBAC (M · FR-A1–FR-A4)**
  - [x] Halaman login OTP email untuk tim internal. Hubungkan login email/password jika backend mengaktifkannya.
  - [x] Muat profil dan cakupan proyek dengan `GET /users/me`, sediakan edit nomor HP dan logout, serta tangani sesi kedaluwarsa sesuai kontrak API.
  - [x] Terapkan pemeriksaan sesi dan peran pada rute untuk Admin, Project Manager, Marketing, Finance, dan Owner. Tampilkan data dan aksi sesuai izin proyek/unit yang ditegakkan API.
  - [x] Tambahkan manajemen user, peran, dan cakupan proyek untuk Admin, serta tabel dari `GET /audit-logs` dengan filter aktor, entitas, dan waktu.

---

## 2. Modul Master Data & Konfigurasi — Admin (PRD 7.2)

- [x] **FR-M1 (M) — CRUD Proyek, Cluster/Blok, Tipe Unit & Unit**
  - [x] Halaman daftar & form CRUD Proyek (termasuk koordinat OpenStreetMap).
  - [x] CRUD Cluster/Blok & Tipe Unit (LT/LB, spesifikasi).
  - [x] CRUD Unit + fitur **Impor Massal via Excel/CSV** dengan validasi preview sebelum simpan.
- [x] **FR-M2 (S) — Site Plan Digital Interaktif (OpenStreetMap / SVG Overlay)**
  - [x] Visualisasi denah unit dengan pewarnaan otomatis berdasarkan status progres (Belum Mulai, Berjalan, Terlambat, Selesai).
  - [x] Klik unit pada denah untuk membuka drawer detail progres & foto terbaru.
- [x] **FR-M3 (M) — Template Milestone & Bobot**
  - [x] Konfigurasi 7 tahapan konstruksi default (total bobot wajib 100%) dan sub-item checklist.
  - [x] Fitur duplikasi template milestone antar tipe unit.
- [x] **FR-M4 & FR-M5 (M) — Penugasan & Mapping**
  - [x] Penugasan unit/blok ke Pengawas Lapangan & Kontraktor.
  - [x] Mapping Buyer ke Unit (mendukung 1 buyer memiliki banyak unit) + kirim undangan otomatis via Email/WhatsApp.
- [x] **FR-M6 (M) — Rencana Jadwal (Baseline Schedule)**
  - [x] Pengaturan tanggal mulai & target selesai per milestone (per unit atau batch per blok) menggunakan Date Picker.

---

## 3. Modul Project Manager, Marketing, Admin & Finance (PRD 7.5)

- [x] **Dashboard Proyek dan Detail Unit (M)**
  - [x] Tampilkan daftar proyek dan unit sesuai cakupan akun, dengan progres, status jadwal, milestone, dan galeri. Gunakan `GET /projects`, `GET /units`, `GET /units/:id`, dan `GET /media`.
- [x] **FR-P1 (M) — Antrian Verifikasi Progres (PM)**
  - [x] Tampilkan tabel dan panel detail dari `GET /approvals/pending` untuk update Tim Lapangan berstatus `pending_pm`.
  - [x] Preview foto bergeotag, lokasi pin OpenStreetMap, dan delta persentase.
  - [x] Kirim keputusan **Setujui** atau **Minta Revisi** melalui `POST /approvals/:updateId/decision`, dengan komentar wajib untuk revisi. Setelah berhasil, muat kembali antrian dan detail agar status sesuai data server.
- [x] **FR-P2 (M) — Pemantauan Unit Terlambat**
  - [x] Daftar unit yang tertinggal dari baseline sesuai status jadwal dari API.
  - [x] Filter berdasarkan Proyek, Kontraktor, Pengawas Lapangan, dan rentang tanggal.
- [x] **FR-P3 (M) — Broadcast Pengumuman**
  - [x] Form `POST /announcements` untuk semua buyer dalam cakupan pengirim atau segmen proyek, cluster/blok, dan unit. Tampilkan kanal yang didukung API (push, WhatsApp, email).
- [x] **FR-P4 (S) — Manajemen Tiket Komplain & Defect**
  - [x] Kanban / tabel tiket buyer & snagging lapangan: assign PIC, balas tiket, ubah status, dan indikator SLA sederhana.
- [x] **FR-P5 (M) — Portal Marketing (Read-only)**
  - [x] Galeri progres & status unit per proyek untuk bahan komunikasi cepat ke prospek/buyer.
  - [x] Manajemen permintaan jadwal kunjungan lokasi dari buyer (C · FR-B8, `GET /site-visits`, `PATCH /site-visits/:id`).
- [x] **FR-P6 (S) — Portal Finance (Termin & Progres Tervalidasi)**
  - [x] Tabel progres tervalidasi PM yang terhubung dengan jadwal termin buyer & pencairan termin kontraktor.
- [x] **FR-P7 (M) — Ekspor Laporan Excel & PDF**
  - [x] Unduh rekap progres per proyek/cluster melalui `GET /reports/export` dengan filter aktif. Tampilkan pesan jika ekspor gagal.
- [x] **FR-P8 (S) — Manajemen Dokumen Unit & Proyek**
  - [x] Unggah, verifikasi, dan arsip dokumen (SPR, PPJB, Denah, PBG, Sertifikat, BAST) per unit dan proyek sesuai izin.

---

## 4. Dashboard Eksekutif Owner / Manajemen (PRD 7.6)

- [x] **FR-O1 (M) — Ringkasan Portofolio**
  - [x] Gunakan `GET /owner/portfolio-summary` untuk menampilkan jumlah proyek, total unit, rata-rata progres, unit selesai, dan unit terlambat. Tampilkan KPI proyek terpilih dan daftar unit terlambat pada layar yang sama.
- [x] **FR-O2 (S) — Heatmap / Site Plan Seluruh Proyek**
  - [x] Peta sebaran proyek menggunakan **OpenStreetMap (Leaflet)** + heatmap status progres unit.
- [x] **FR-O3 (S) — Grafik S-Curve (Rencana vs Aktual)**
  - [x] Gunakan `GET /owner/s-curve/:projectId` untuk membandingkan progres kumulatif rencana terhadap aktual mingguan.
- [x] **FR-O4 (M) — Top Keterlambatan Unit & Kontraktor**
  - [x] Gunakan `GET /owner/delayed-units` untuk menampilkan ranking unit dan kontraktor dengan deviasi keterlambatan tertinggi.
- [x] **FR-O5 (S) — Laporan Mingguan Otomatis (PDF)**
  - [x] Pengaturan jadwal pengiriman ringkasan PDF mingguan ke Email/WhatsApp Owner + tombol unduh manual.
- [x] **FR-O6 (M) — Panel Notifikasi Eskalasi**
  - [x] Gunakan `GET /notifications` untuk menampilkan peringatan dini keterlambatan dan tautan ke proyek/unit terkait. Tampilkan komplain melewati SLA saat modul tiket tersedia.
- [x] **FR-O7 (C) — Korelasi Status Penjualan vs Progres**
  - [x] Grafik perbandingan unit terjual (Cash/KPR/Inhouse) terhadap kesiapan progres pembangunan.
- [x] **FR-O8 (M) — Drill-Down Hierarkis**
  - [x] Navigasi cepat: **Proyek → Cluster/Blok → Unit → Galeri Foto Bergeotag & Audit Riwayat**.

---

## 5. Pengujian & Deployment Web

- [x] Verifikasi lokal akses lima peran, cakupan proyek, akses langsung, respons `401`/`403`, logout, dan filter tabel.
- [ ] Verifikasi kedaluwarsa dan pencabutan sesi dengan autentikasi backend staging.
- [ ] Uji alur pilot satu proyek dengan API dan aplikasi mobile. Buat unit serta baseline, kirim progres dan foto dari lapangan, minta revisi, lalu setujui update. Verifikasi buyer hanya melihat progres yang disetujui, notifikasi sampai dalam < 1 menit, dan aksi tercatat di audit.
- [x] Cocokkan KPI Owner, keterlambatan, serta isi ekspor Excel dan PDF dengan fixture API demo. Periksa alur navigasi, notifikasi, dan peta di Chrome desktop dan tablet.
- [ ] Cocokkan KPI, daftar keterlambatan, dan hasil ekspor dengan data staging. Ukur target < 3 detik pada 4G untuk skala 20 proyek dan 3.000 unit.
- [x] Jalankan lint, TypeScript, dan build produksi. Uji OTP, filter tanggal, ekspor PDF, navigasi responsif, serta URL terbatas di Chrome, Firefox, dan WebKit pada desktop dan tablet.
- [x] Uji proxy build produksi dengan layanan REST lokal untuk login, Bearer, berkas unduhan, dan pembersihan cookie pada `401`.
- [ ] Jalankan uji penerimaan di Microsoft Edge dan Safari pada desktop dan tablet. Safari 18.4 berhenti di layar muat pada versi yang menggunakan streaming. Build terkini merender halaman per permintaan dan sudah lulus uji WebKit, sedangkan uji ulang Safari native masih terbuka.
- [ ] Siapkan staging/production (VPS Jakarta + HTTPS/TLS) dan tuntaskan temuan kritis/major sebelum persetujuan UAT.
