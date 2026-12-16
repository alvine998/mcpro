"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import {
  ArrowLeft, ArrowDown, CheckCircle2, Pause, Play, ArrowRight, ArrowUp, ArrowUpRight, BookOpen, Camera, ChartNoAxesCombined,
  ClipboardCheck, FileChartColumn, House, Mail, MapPin, Menu, MessageCircle, Phone, Plus, X,
} from "lucide-react";
import { Brand } from "@/components/brand";
import dusk from "@/public/construction.webp";
import { Stages } from "./stages";
import site from "@/public/construction-daylight.webp";
import styles from "./landing.module.css";

const propertySite = "https://midlandproperti.id";

const links = [
  ["beranda", "Beranda"], ["fitur", "Fitur"], ["tahapan", "Tahapan"], ["cara-kerja", "Cara Kerja"], ["faq", "FAQ"], ["kontak", "Kontak"],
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

function UnitPreview({ onSelect }: { onSelect: () => void }) {
  const [selected, setSelected] = useState(2);
  const unit = units[selected];

  return <div className={styles.preview} role="group" aria-label="Contoh progres unit">
    {units.map(({ name }, index) => (
      <button key={name} type="button" className={styles.marker} aria-label={`Lihat contoh unit ${name}`}
        aria-pressed={selected === index} onClick={() => { onSelect(); setSelected(index); }} />
    ))}
    <div className={styles.card} aria-live="polite">
      <div className={styles.unit}><House size={18} />Unit {unit.name}<span>Contoh</span></div>
      <div className={styles.status}>Progres pembangunan<strong>{unit.progress}%</strong></div>
      <div className={styles.track}><div style={{ width: `${unit.progress}%` }} /></div>
      <p key={unit.name}>{unit.stage}</p>
    </div>
  </div>;
}

const slides = [
  {
    title: <>Pantau progres<br />pembangunan<br /><em>lebih mudah.</em></>,
    description: "Ikuti perkembangan setiap unit Midland Properti, dari fondasi hingga serah terima, dalam satu dashboard.",
  },
  {
    title: <>Lihat kondisi<br />unit lewat<br /><em>foto lapangan.</em></>,
    description: "Bandingkan foto pekerjaan dari waktu ke waktu untuk melihat perubahan di setiap unit.",
  },
  {
    title: <>Periksa hasil<br />kerja sebelum<br /><em>menyetujui.</em></>,
    description: "Cocokkan laporan pengawas dengan bukti foto. Minta perbaikan jika pekerjaan belum sesuai.",
  },
];

function Hero() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const start = useRef<number | null>(null);
  const advance = (step: number) => setIndex(current => (current + step + slides.length) % slides.length);

  useEffect(() => {
    if (paused) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timer = window.setInterval(() => {
      if (!motion.matches && !document.hidden && window.scrollY < 250) advance(1);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [paused]);

  function move(step: number) {
    setPaused(true);
    advance(step);
  }

  return <section className={styles.hero} aria-label="Sorotan MCPRO" aria-roledescription="karusel"
    onFocus={event => { if (!event.target.closest("[data-playback]")) setPaused(true); }}
    onKeyDown={event => {
      if (event.key === "ArrowLeft") move(-1);
      if (event.key === "ArrowRight") move(1);
    }}
    onTouchStart={event => { start.current = event.touches[0].clientX; }}
    onTouchEnd={event => {
      if (start.current === null) return;
      const delta = start.current - event.changedTouches[0].clientX;
      if (Math.abs(delta) > 60) move(Math.sign(delta));
      start.current = null;
    }}>
    <div className={styles.scene} data-slide={index}>
      <Image src={site} alt="" fill preload sizes="100vw" />
      <Image src={dusk} alt="" fill sizes="100vw" />
      {index === 0 ? <UnitPreview onSelect={() => setPaused(true)} /> : <div key={index} className={styles.preview}>
        {index === 1 && <div className={styles.frame} />}
        <div className={styles.card}>
          <div className={styles.unit}>{index === 1 ? <Camera size={18} /> : <CheckCircle2 size={18} />} Unit A-12<span>Contoh</span></div>
          <div className={styles.status}>{index === 1 ? "Foto lapangan" : "Status laporan"}<strong>{index === 1 ? "03 / 06" : "Disetujui"}</strong></div>
          <p>{index === 1 ? "Pemasangan dinding lantai dua" : "Pekerjaan dinding telah diperiksa."}</p>
        </div>
      </div>}
    </div>
    <div className={styles.wrap}>
      <div className={styles.copy}>
        <p className={styles.kicker}>Midland Construction Progress</p>
        <div aria-live={paused ? "polite" : "off"}>
          <div key={index} className={styles.message}>
            <h1>{slides[index].title}</h1>
            <div className={styles.descriptions}>
              {slides.map(({ description }, i) => <p key={description} className={styles.intro}
                aria-hidden={i !== index}>{description}</p>)}
            </div>
          </div>
        </div>
        <div className={styles.actions}>
          <Link href="/login" className={styles.primary}>Buka Dashboard <ArrowRight size={19} /></Link>
          <a href="#fitur" className={styles.secondary}>Jelajahi Fitur <ArrowDown size={17} /></a>
        </div>
        <div className={styles.controls}>
          <button aria-label="Slide sebelumnya" onClick={() => move(-1)}><ArrowLeft size={18} /></button>
          <button aria-label="Slide berikutnya" onClick={() => move(1)}><ArrowRight size={18} /></button>
          <span>0{index + 1}</span>
          <div className={styles.track}><div style={{ width: ((index + 1) / slides.length * 100) + "%" }} /></div>
          0{slides.length}
          <button data-playback aria-label={paused ? "Putar otomatis" : "Jeda slide"} onClick={() => setPaused(!paused)}>
            {paused ? <Play size={14} /> : <Pause size={14} />}
          </button>
        </div>
      </div>
    </div>
  </section>;
}

export function Landing() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("beranda");
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const sections = links.map(([id]) => document.getElementById(id)!);
    const update = () => {
      const current = sections.filter(section => section.getBoundingClientRect().top <= Math.min(window.innerHeight * .35, 220));
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      setActive(atEnd ? "kontak" : current.at(-1)?.id ?? "beranda");
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    const lenis = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? null : new Lenis({ autoRaf: true, anchors: true, lerp: .095, stopInertiaOnNavigate: true });
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add(styles.visible);
        observer.unobserve(entry.target);
      }
    });
    document.querySelectorAll(`.${styles.reveal}`).forEach(element => observer.observe(element));
    return () => {
      lenis?.destroy();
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
          <a href={propertySite} target="_blank" rel="noopener" className={styles.buy} onClick={() => setOpen(false)}>
            Beli Properti <ArrowUpRight size={16} />
          </a>
        </nav>
        <Link href="/login" className={styles.primary}>Masuk <ArrowUpRight size={18} /></Link>
      </div>
    </header>
    <main>
      <Hero />
      <section className={styles.features} id="fitur" aria-label="Fitur utama">
        <div className={styles.wrap}>
          {features.map(({ icon: Icon, label, text }) => <article key={label} className={styles.reveal}>
            <Icon size={27} strokeWidth={1.75} />
            <h2>{label}</h2><p>{text}</p>
          </article>)}
        </div>
      </section>
      <Stages />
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
      <section id="kontak" className={styles.contact}>
        <div className={styles.wrap}>
          <div className={styles.reveal}>
            <p className={styles.kicker}>Midland Properti</p>
            <h2>Sedang mencari <em>properti?</em></h2>
            <p>Lihat pilihan properti, cek lokasi proyek, dan simulasikan cicilan di situs Midland Properti.</p>
            <a href={propertySite} target="_blank" rel="noopener" className={styles.primary}>
              Beli Properti <ArrowUpRight size={19} />
            </a>
          </div>
          <div className={styles.reveal}>
            <h3>Hubungi kami</h3>
            <address>
              <a href="https://wa.me/6285693303393" target="_blank" rel="noopener">
                <MessageCircle size={19} /> Chat WhatsApp <ArrowUpRight size={16} />
              </a>
              <a href="tel:+6285693303393"><Phone size={19} /> +62 856-9330-3393</a>
              <a href="mailto:info@midlandproperti.com"><Mail size={19} /> info@midlandproperti.com</a>
              <span><MapPin size={19} /> Jl. Tenggiri No. 17, RT 5/RW 8, Tanjung Priok, Jakarta Utara 14310</span>
            </address>
            <h3>Media sosial</h3>
            <div className={styles.social}>
              <a href="https://instagram.com/midland.properti" target="_blank" rel="noopener">Instagram <ArrowUpRight size={16} /></a>
              <a href="https://facebook.com/midlandproperti" target="_blank" rel="noopener">Facebook <ArrowUpRight size={16} /></a>
            </div>
          </div>
        </div>
      </section>
    </main>
    <footer><div className={styles.wrap}>
      <span>© Midland Properti</span><Link href="/privacy-policy">Kebijakan Privasi</Link>
      <a href="#beranda" aria-label="Kembali ke atas"><ArrowUp size={20} /></a>
    </div></footer>
  </div>;
}
