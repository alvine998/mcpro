"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import {
  ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, BookOpen, Camera, ChartNoAxesCombined,
  ClipboardCheck, FileChartColumn, House, Menu, Plus, X,
} from "lucide-react";
import { Brand } from "@/components/brand";
import site from "@/public/construction-daylight.webp";
import styles from "./landing.module.css";

const links = [
  ["beranda", "Beranda"], ["fitur", "Fitur"], ["cara-kerja", "Cara Kerja"], ["faq", "FAQ"],
];

const units = [
  { name: "A-08", progress: 40, stage: "Struktur utama" },
  { name: "A-10", progress: 60, stage: "Dinding & atap" },
  { name: "A-12", progress: 75, stage: "Instalasi MEP" },
];

const features = [
  { icon: ChartNoAxesCombined, label: "Progres Unit", text: "Lihat persentase dan tahap pekerjaan setiap unit." },
  { icon: Camera, label: "Dokumentasi Foto", text: "Telusuri perubahan di lokasi lewat foto lapangan." },
  { icon: ClipboardCheck, label: "Verifikasi Progres", text: "Periksa bukti pekerjaan sebelum menyetujui laporan." },
  { icon: FileChartColumn, label: "Laporan Proyek", text: "Ekspor rekap pembangunan untuk evaluasi tim." },
];

const questions = [
  ["Siapa yang bisa masuk ke dashboard?", "Dashboard web ditujukan untuk tim internal Midland Properti. Setiap anggota tim melihat proyek dan menu sesuai hak aksesnya."],
  ["Bagaimana pembeli memantau unitnya?", "Gunakan aplikasi seluler MCPRO dengan akun yang terhubung ke unit Anda. Hubungi tim Midland Properti jika unit belum muncul."],
  ["Apa arti persentase progres unit?", "Setiap tahap pekerjaan memiliki bobot. Persentase progres menunjukkan jumlah bobot pekerjaan yang telah disetujui untuk unit tersebut."],
  ["Bagaimana jika saya belum punya akun?", "Hubungi administrator Midland Properti untuk mendaftarkan akun dan mengatur akses proyek Anda."],
];

function UnitPreview() {
  const [selected, setSelected] = useState(2);
  const unit = units[selected];

  return <div className={styles.preview} role="group" aria-label="Contoh progres unit">
    {units.map(({ name }, index) => (
      <button key={name} type="button" className={styles.marker} aria-label={`Lihat contoh unit ${name}`}
        aria-pressed={selected === index} onClick={() => setSelected(index)} />
    ))}
    <div className={styles.card} aria-live="polite">
      <div className={styles.unit}><House size={18} />Unit {unit.name}<span>Contoh</span></div>
      <div className={styles.status}>Progres pembangunan<strong>{unit.progress}%</strong></div>
      <div className={styles.track}><div style={{ width: `${unit.progress}%` }} /></div>
      <p key={unit.name}>{unit.stage}</p>
    </div>
  </div>;
}

export function Landing() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("beranda");
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const sections = links.map(([id]) => document.getElementById(id)!);
    const update = () => {
      const current = sections.filter(section => section.getBoundingClientRect().top <= window.innerHeight * .35);
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      setActive(atEnd ? "faq" : current.at(-1)?.id ?? "beranda");
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    const lenis = new Lenis({ autoRaf: true, anchors: true, lerp: .095, stopInertiaOnNavigate: true });
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add(styles.visible);
        observer.unobserve(entry.target);
      }
    });
    document.querySelectorAll(`.${styles.reveal}`).forEach(element => observer.observe(element));
    return () => {
      lenis.destroy();
      observer.disconnect();
      window.removeEventListener("scroll", update);
    };
  }, []);

  return <div className={styles.page} id="beranda">
    <header className={styles.header} onKeyDown={event => {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    }} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <div className={styles.wrap}>
        <a href="#beranda" className={styles.logo} onClick={() => setOpen(false)}><Brand /></a>
        <button ref={toggle} className={styles.menu} aria-expanded={open} aria-controls="navigation"
          aria-label={open ? "Tutup menu" : "Buka menu"} onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        <nav id="navigation" className={open ? styles.open : ""} aria-label="Navigasi utama">
          {links.map(([id, label]) => <a key={id} href={`#${id}`} aria-current={active === id ? "location" : undefined}
            onClick={() => setOpen(false)}>{label}</a>)}
        </nav>
        <Link href="/login" className={styles.primary}>Masuk <ArrowUpRight size={18} /></Link>
      </div>
    </header>
    <main>
      <section className={styles.hero}>
        <div className={styles.scene}>
          <Image src={site} alt="" fill preload sizes="100vw" />
          <UnitPreview />
        </div>
        <div className={styles.wrap}>
          <div className={styles.copy}>
            <p className={styles.kicker}>Midland Construction Progress</p>
            <h1>Pantau progres<br />pembangunan<br /><em>lebih mudah.</em></h1>
            <p className={styles.intro}>Ikuti perkembangan setiap unit Midland Properti, dari fondasi hingga serah terima, dalam satu dashboard.</p>
            <div className={styles.actions}>
              <Link href="/login" className={styles.primary}>Buka Dashboard <ArrowRight size={19} /></Link>
              <a href="#fitur" className={styles.secondary}>Jelajahi Fitur <ArrowDown size={17} /></a>
            </div>
          </div>
        </div>
      </section>
      <section className={styles.features} id="fitur" aria-label="Fitur utama">
        <div className={styles.wrap}>
          {features.map(({ icon: Icon, label, text }) => <article key={label} className={styles.reveal}>
            <Icon size={27} strokeWidth={1.75} />
            <h2>{label}</h2><p>{text}</p>
          </article>)}
        </div>
      </section>
      <section id="cara-kerja" className={styles.workflow}>
        <div className={styles.wrap}>
          <div className={styles.reveal}>
            <p className={styles.kicker}>Cara Kerja</p>
            <h2>Dari lapangan ke <em>dashboard.</em></h2>
            <a href="/Panduan-MCPRO.pdf" target="_blank" rel="noopener" className={styles.secondary}>
              <BookOpen size={18} /> Panduan MCPRO (PDF) <ArrowUpRight size={16} />
            </a>
          </div>
          <ol>
            <li className={styles.reveal}><h3>Catat pekerjaan</h3><p>Pengawas memilih unit, mencatat tahap pekerjaan, dan mengunggah foto dari lokasi.</p></li>
            <li className={styles.reveal}><h3>Periksa bukti lapangan</h3><p>Manajer proyek meninjau laporan dan menyetujui progres atau meminta perbaikan.</p></li>
            <li className={styles.reveal}><h3>Pantau hasilnya</h3><p>Tim melihat progres yang disetujui dan menindaklanjuti unit yang tertinggal dari jadwal.</p></li>
          </ol>
        </div>
      </section>
      <section id="faq" className={styles.faq}>
        <div className={styles.wrap}>
          <div className={styles.reveal}><p className={styles.kicker}>FAQ</p><h2>Pertanyaan <em>umum.</em></h2></div>
          <div>{questions.map(([question, answer]) => <details key={question} className={styles.reveal}>
            <summary>{question}<Plus size={20} /></summary><p>{answer}</p>
          </details>)}</div>
        </div>
      </section>
    </main>
    <footer><div className={styles.wrap}>
      <span>© Midland Properti</span><Link href="/privacy-policy">Kebijakan Privasi</Link>
      <a href="#beranda" aria-label="Kembali ke atas"><ArrowUp size={20} /></a>
    </div></footer>
  </div>;
}
