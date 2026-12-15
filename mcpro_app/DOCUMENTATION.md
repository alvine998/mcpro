# Midland Build Tracker — Mobile App Documentation (`mcpro_app`)

Dokumentasi teknis dan arsitektur aplikasi mobile **Midland Build Tracker** (Android & iOS) untuk **Midland Properti**, dikembangkan berdasarkan **PRD Midland Build Tracker v1.0**.

---

## 1. Gambaran Umum & Konsep Desain

- **Framework**: React Native `0.88.2` + TypeScript `6.0` (satu codebase untuk Android & iOS).
- **Konsep UI/UX**: Ruang kerja setelah masuk menggunakan hijau Midland, latar hangat, kartu putih, dan navigasi bawah sesuai peran.
- **Lokalisasi**: Bahasa Indonesia sebagai bahasa utama, format Rupiah (`Rp`), tanggal Indonesia (`DD Bulan YYYY`), dan zona waktu WIB.
- **Label & Placeholder Input**: Seluruh `TextInput` setelah masuk menggunakan `FormInput` dengan label eksplisit di atas, teks placeholder panduan di dalam kolom kosong (mis. contoh isi seperti `08xxxxxxxxxx` atau `Contoh: 60`), dan teks bantuan opsional di bawah.
- **Select Date Picker**: Seluruh pemilihan tanggal menggunakan komponen kalender modal `DatePickerField`.

---

## 2. Stack & Libraries Utama

| Kebutuhan | Implementasi | Lokasi |
| --- | --- | --- |
| HTTP Client | `axios` (dengan interceptor JWT & dummy-data switch `USE_DUMMY_API`) | `src/services/apiClient.ts`, `src/services/buildTrackerService.ts` |
| Ikon | `react-native-vector-icons` (`MaterialCommunityIcons` via `AppIcon`) | `src/components/common/AppIcon.tsx` |
| Responsif | React Native `Dimensions` (`wp`, `hp`, `scale`, `verticalScale`, `moderateScale`, `isTablet`) | `src/utils/responsive.ts` |
| Notifikasi Toast | Glassmorphic `HotToastViewport` + `hotToast` (`success`, `warning`, `error`, `info`, `fromApiResponse`) | `src/components/common/HotToast.tsx` |
| Peta & Geotag | **OpenStreetMap** (Leaflet + `tile.openstreetmap.org` melalui `react-native-webview` dengan fallback offline) | `src/components/common/OsmMapView.tsx` |
| Penyimpanan Lokal | `@react-native-async-storage/async-storage` | `src/context/AppContext.tsx` |

---

## 3. Arsitektur Folder (App Components Method)

Sesuai pola **App Components**, setiap file di `src/screens/` dibuat sangat ringkas (fokus pada state/orchestration), sementara seluruh komponen UI dipisahkan ke dalam folder per-screen di `src/components/`:

```text
mcpro_app/
├── App.tsx
├── src/
│   ├── theme/
│   │   └── tokens.ts                  # Warna Midland, radius, spacing, tipografi, tata letak
│   ├── utils/
│   │   ├── responsive.ts              # Scaling responsif berbasis Dimensions
│   │   └── formatters.ts              # Format tanggal Indonesia, Rupiah, WIB
│   ├── types/
│   │   ├── models.ts                  # Tipe entitas domain PRD
│   │   └── navigation.ts              # Tipe navigasi Buyer & Tim Lapangan
│   ├── data/
│   │   └── mockData.ts                # Dummy data realistis Midland Properti (7 tahapan = 100%)
│   ├── services/
│   │   ├── apiClient.ts               # Konfigurasi Axios + Bearer JWT interceptor
│   │   └── buildTrackerService.ts     # Seluruh endpoint API (siap sambung ke mcpro_api)
│   ├── context/
│   │   └── AppContext.tsx             # Global state, mode offline, & integrasi hotToast
│   ├── navigation/
│   │   └── AppNavigator.tsx           # Role-based navigator (Auth, Buyer Tabs, Field Tabs)
│   ├── components/
│   │   ├── common/                    # SurfaceCard, AppButton, FormInput, FormSheet, ChoiceGroup, DatePickerField, ScreenHeader, AppTabBar, StatusBadge
│   │   ├── auth/                      # AuthBrandHero, AuthRoleToggle, AuthOtpCard
│   │   ├── buyerHome/                 # BuyerWelcomeBanner, BuyerUnitCard, BuyerVisitModal
│   │   ├── unitDetail/                # UnitOverviewCard, MilestoneTimelineList, UnitMapAndHandoverCard
│   │   ├── gallery/                   # GalleryPhotoCard, GalleryViewer
│   │   ├── documents/                 # DocumentItemCard, PaymentTerminCard
│   │   ├── tickets/                   # TicketCard, CreateTicketModal
│   │   ├── notifications/             # NotificationCard
│   │   ├── profile/                   # ProfileSummaryCard, ProfileSettingsForm
│   │   ├── fieldUnits/                # FieldStatusBanner, FieldUnitCard, BulkUpdateModal
│   │   ├── fieldUpdate/               # MilestoneChecklistEditor
│   │   ├── fieldCamera/               # GeotagCameraPreview
│   │   ├── fieldSync/                 # OfflineQueueCard
│   │   ├── fieldDailyReport/          # DailyReportForm, DailyReportHistoryCard
│   │   └── fieldDefects/              # DefectCard, CreateDefectModal
│   └── screens/                       # 14 screen ringkas (Auth, Buyer, Tim Lapangan)
```

---

## 4. Cakupan Fitur terhadap PRD v1.0

### Autentikasi & Akun (7.1)
- **FR-A1**: Login OTP Email (`AuthScreen` — demo OTP `123456`).
- **FR-A2**: Role-Based Access Control (RBAC) memisahkan tampilan **Buyer Unit** dan **Pengawas Lapangan** dalam satu aplikasi.
- **FR-A3**: Kelola profil, ubah nomor HP, dan keluar dari perangkat (`BuyerProfileScreen`).
- **FR-A5**: Toggle kunci Biometrik / PIN di pengaturan profil.

### Modul Buyer (7.3)
- **FR-B1**: Beranda menampilkan daftar unit milik buyer, persentase progres, tahap saat ini, dan estimasi serah terima (`BuyerHomeScreen`).
- **FR-B2**: Timeline 7 tahapan konstruksi default dengan bobot 100% (Persiapan & Pondasi 15%, Struktur 20%, Dinding & Plester 15%, Atap 10%, MEP 10%, Finishing 20%, QC & Serah Terima 10%) (`UnitDetailScreen`).
- **FR-B3**: Galeri foto bergeotag & watermark tanggal/jam WIB per tahap (`BuyerGalleryScreen`).
- **FR-B4**: Pusat notifikasi update progres, pengumuman, dan serah terima (`NotificationsScreen`).
- **FR-B5**: Dokumen unit (SPR, PPJB, Denah, PBG, Sertifikat) siap lihat/unduh (`BuyerDocumentsScreen`).
- **FR-B6**: Pengajuan & pelacakan tiket komplain/permintaan (`BuyerTicketsScreen`).
- **FR-B7**: Informasi jadwal & status pembayaran termin (read-only) (`BuyerDocumentsScreen`).
- **FR-B8**: Permintaan jadwal kunjungan lokasi dengan Select Date Picker (`BuyerVisitModal`).
- **FR-B9**: Kontak cepat ke marketing via WhatsApp langsung dari beranda (`BuyerWelcomeBanner`).
- **FR-B10**: Konfirmasi serah terima & tanda tangan Berita Acara (BAST) digital (`UnitMapAndHandoverCard`).

### Modul Tim Lapangan (7.4)
- **FR-L1**: Daftar unit tugas dengan filter blok & pencarian (`FieldUnitsScreen`).
- **FR-L2**: Update progres cepat (≤ 3 ketukan): checklist sub-item, persentase otomatis/manual, tanggal, catatan (`FieldUnitUpdateScreen`).
- **FR-L3**: Kamera bergeotag dengan watermark tanggal, jam WIB, dan koordinat GPS OpenStreetMap (`FieldCameraScreen`).
- **FR-L4**: Mode offline dan antrean persisten dengan sinkronisasi manual (`FieldSyncScreen`).
- **FR-L5**: Laporan harian lapangan: tanggal, cuaca, jumlah pekerja, unit aktif, kendala (`FieldDailyReportScreen`).
- **FR-L6**: Update massal satu blok sekaligus (`BulkUpdateModal`).
- **FR-L7**: Pencatatan & pelacakan perbaikan defect/snagging (`FieldDefectsScreen`).

---

## 5. Cara Menjalankan & Integrasi API

Jalankan migrasi, seed, dan server sesuai [panduan mcpro_api](../mcpro_api/README.md). Aplikasi memakai OTP email dari API. Gunakan akun pembeli atau pengawas lapangan yang aktif.

| Lingkungan | Base URL bawaan Metro |
| --- | --- |
| Emulator Android | `http://10.0.2.2:4000/api/v1` |
| Simulator iOS | `http://localhost:4000/api/v1` |
| Rilis (tanpa `MCPRO_API_BASE_URL`) | `https://mcpro-api.alvineitsolutions.com/api/v1` |

Jalankan `npm ci`, lalu `npm start` di folder `mcpro_app`. Jalankan `npm run android` di terminal lain. Untuk iOS, jalankan `pod install` dari folder `ios`, lalu `npm run ios` dari `mcpro_app`. Untuk perangkat fisik, emulator, atau simulator yang ingin memakai API yang dideploy, atur URL HTTPS saat menjalankan Metro atau membangun aplikasi rilis.

```sh
MCPRO_API_BASE_URL=https://mcpro-api.alvineitsolutions.com/api/v1 npm start -- --reset-cache
```

Kode membaca URL saat bundle dibuat. Untuk mencoba data contoh, jalankan `MCPRO_DEMO=true npm start -- --reset-cache` dan masukkan OTP `123456`.

Pengawas dapat mengambil foto melalui kamera dan memberi izin lokasi presisi, lalu memilih foto tersebut sebagai lampiran saat mengajukan progres. Foto dan payload yang dibuat saat offline disimpan di perangkat berdasarkan akun dan URL API. Aktifkan mode online dan buka **Sinkronisasi** untuk mengirim antrean. Pembeli melihat foto dan progres setelah PM menyetujui. Aplikasi membuka invoice dan bukti bayar dari PDF yang diunggah Finance di web.
