import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/brand";
import styles from "./privacy-policy.module.css";

export const metadata: Metadata = {
  title: "Kebijakan Privasi | Midland Build Tracker",
  description: "Kebijakan Privasi resmi aplikasi mobile dan web Midland Build Tracker (com.mcpro.app) oleh Midland Properti.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.topbar}>
          <Brand />
          <Link href="/login" className={styles.backLink}>
            <ArrowLeft size={16} aria-hidden="true" />
            Masuk ke Dashboard
          </Link>
        </header>

        <article className={`panel ${styles.card}`}>
          <div className={styles.header}>
            <p className="eyebrow">Midland Properti</p>
            <h1>Kebijakan Privasi (Privacy Policy)</h1>
            <p className={styles.meta}>
              Berlaku efektif: 16 Desember 2026 &middot; Aplikasi: <strong>Midland Build Tracker</strong> (<code>com.mcpro.app</code>)
            </p>
          </div>

          <section className={styles.section}>
            <h2>1. Pendahuluan</h2>
            <p>
              Midland Properti (&ldquo;kami&rdquo;) berkomitmen untuk melindungi privasi dan keamanan data pribadi
              pengguna aplikasi mobile <strong>Midland Build Tracker</strong> di Google Play Store serta layanan web
              terkait. Kebijakan Privasi ini menjelaskan bagaimana kami mengumpulkan, menggunakan, menyimpan, dan
              melindungi informasi Anda saat menggunakan aplikasi.
            </p>
          </section>

          <section className={styles.section}>
            <h2>2. Informasi yang Kami Kumpulkan</h2>
            <p>Untuk menjalankan fitur pemantauan pembangunan dan operasional proyek, kami dapat mengumpulkan data berikut:</p>
            <ul>
              <li>
                <strong>Informasi Akun &amp; Profil:</strong> Nama, alamat email, peran pengguna (seperti pembeli unit,
                pengawas lapangan, admin, atau manajemen), serta informasi unit atau proyek yang terkait dengan akun Anda.
              </li>
              <li>
                <strong>Data Autentikasi:</strong> Kode OTP email dan token sesi yang disimpan secara aman di perangkat
                menggunakan mekanisme penyimpanan terenkripsi (Keychain/Keystore).
              </li>
              <li>
                <strong>Foto &amp; Dokumen Lapangan:</strong> Gambar progres konstruksi, foto dokumentasi kunjungan,
                lampiran tiket komplain/defek, serta dokumen proyek yang Anda unggah melalui kamera atau galeri perangkat.
              </li>
              <li>
                <strong>Data Lokasi (GPS):</strong> Koordinat lokasi perkiraan maupun presisi saat pengawas lapangan
                melakukan pelaporan progres konstruksi atau verifikasi aktivitas di lokasi proyek.
              </li>
              <li>
                <strong>Data Teknis &amp; Aktivitas:</strong> Catatan aktivitas audit, jenis perangkat, dan log kesalahan
                untuk menjaga keandalan, keamanan, dan performa aplikasi.
              </li>
            </ul>
          </section>

          <section className={styles.section}>
            <h2>3. Izin Perangkat (Device Permissions)</h2>
            <p>Aplikasi Midland Build Tracker dapat meminta izin perangkat berikut sesuai kebutuhan fitur:</p>
            <ul>
              <li>
                <strong>Lokasi (<code>ACCESS_FINE_LOCATION</code> &amp; <code>ACCESS_COARSE_LOCATION</code>):</strong>{" "}
                Digunakan untuk memverifikasi lokasi pelaporan progres konstruksi dan kunjungan lapangan.
              </li>
              <li>
                <strong>Kamera &amp; Galeri Foto:</strong> Digunakan untuk mengambil atau memilih foto dokumentasi
                progres pembangunan dan pengajuan komplain unit.
              </li>
              <li>
                <strong>Akses Internet:</strong> Digunakan untuk menyinkronkan data proyek, progres unit, jadwal
                kunjungan, dan laporan secara real-time dengan server kami.
              </li>
            </ul>
          </section>

          <section className={styles.section}>
            <h2>4. Cara Kami Menggunakan Informasi</h2>
            <ul>
              <li>Memverifikasi identitas pengguna dan mengamankan akses akun melalui autentikasi OTP/login internal.</li>
              <li>Menampilkan dan memperbarui progres pembangunan unit, milestone konstruksi, dan laporan lapangan.</li>
              <li>Mengelola tiket komplain, persetujuan progres, jadwal kunjungan lokasi, dan informasi termin pembayaran.</li>
              <li>Menjaga jejak audit operasional, mencegah penyalahgunaan akses, serta meningkatkan kualitas layanan.</li>
            </ul>
          </section>

          <section className={styles.section}>
            <h2>5. Penyimpanan, Keamanan, dan Berbagi Data</h2>
            <p>
              Kami tidak menjual atau menyewakan data pribadi Anda kepada pihak ketiga. Komunikasi antara aplikasi dan
              server dilindungi menggunakan enkripsi HTTPS/TLS, serta akses data dibatasi berdasarkan peran pengguna.
              Data proyek dan dokumentasi hanya dapat diakses oleh pihak internal yang berwenang dalam pengelolaan
              proyek Midland Properti atau apabila diwajibkan oleh ketentuan hukum yang berlaku.
            </p>
          </section>

          <section className={styles.section}>
            <h2>6. Retensi dan Penghapusan Data</h2>
            <p>
              Kami menyimpan data pribadi Anda selama akun Anda aktif atau selama diperlukan untuk memenuhi tujuan
              operasional proyek dan kewajiban hukum. Anda dapat mengajukan permintaan pembaruan maupun penghapusan akun
              dan data pribadi Anda dengan menghubungi tim dukungan kami melalui kontak di bawah ini.
            </p>
          </section>

          <section className={styles.section}>
            <h2>7. Privasi Anak</h2>
            <p>
              Aplikasi Midland Build Tracker ditujukan untuk pengguna bisnis, pembeli properti, dan tim operasional
              proyek, dan tidak ditujukan untuk anak di bawah usia 13 tahun. Kami tidak secara sengaja mengumpulkan
              data pribadi dari anak-anak.
            </p>
          </section>

          <section className={styles.section}>
            <h2>8. Perubahan Kebijakan &amp; Kontak</h2>
            <p>
              Kebijakan Privasi ini dapat diperbarui sewaktu-waktu menyesuaikan perkembangan fitur atau peraturan yang
              berlaku. Setiap pembaruan akan ditampilkan pada halaman ini beserta tanggal efektif terbarunya.
            </p>
            <div className={styles.contactBox}>
              <strong>Midland Properti &mdash; Tim Dukungan Midland Build Tracker</strong>
              <br />
              Email: <a href="mailto:support@midlandproperti.co.id">support@midlandproperti.co.id</a>
            </div>
          </section>
        </article>
      </div>
    </main>
  );
}
