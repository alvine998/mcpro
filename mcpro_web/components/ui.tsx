"use client";

import { CalendarDays, ChevronLeft, ChevronRight, CircleAlert, Inbox, LoaderCircle } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { fmtNumber } from "@/lib/format";

export function PageHeading({ eyebrow, title, description, actions }: {
  eyebrow?: string; title: string; description?: string; actions?: ReactNode;
}) {
  return <header className="page-heading">
    <div>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1>{title}</h1>
      {description && <p className="page-description">{description}</p>}
    </div>
    {actions && <div className="page-actions">{actions}</div>}
  </header>;
}

export function Panel({ children, className = "", title, actions }: {
  children: ReactNode; className?: string; title?: string; actions?: ReactNode;
}) {
  return <section className={`panel ${className}`}>
    {(title || actions) && <header className="panel-heading">{title && <h2>{title}</h2>}{actions}</header>}
    {children}
  </section>;
}

export function Field({ label, children, help }: { label: ReactNode; children: ReactNode; help?: ReactNode }) {
  return <div className="field">
    <label className="field-label"><span>{label}</span>{children}</label>
    {help && <small>{help}</small>}
  </div>;
}

export function DatePicker({ label, value, onChange, min, max, required }: {
  label: string; value: string; onChange: (value: string) => void; min?: string; max?: string; required?: boolean;
}) {
  const date = useRef<HTMLInputElement>(null);
  const id = useId();
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <div className="date-picker">
      <input id={id} ref={date} type="date" value={value} min={min} max={max} required={required}
        onChange={(event) => onChange(event.target.value)} />
      {!value && <span className="date-placeholder" aria-hidden="true">Pilih tanggal</span>}
      <button type="button" aria-label={`Buka kalender ${label.toLowerCase()}`} onClick={() => {
        if (date.current?.showPicker) date.current.showPicker();
        else date.current?.focus();
      }}><CalendarDays size={16} /></button>
    </div>
  </div>;
}

export function ListState({ loading, error, empty, onRetry, children }: {
  loading: boolean; error?: string | null; empty?: boolean; onRetry?: () => void; children?: ReactNode;
}) {
  if (loading) return <div className="list-state" role="status"><LoaderCircle className="spin" size={22} /> Memuat data…</div>;
  if (error) return <div className="list-state list-error" role="alert"><CircleAlert size={21} />
    <p>{error}</p>{onRetry && <button type="button" className="button button-ghost" onClick={onRetry}>Coba lagi</button>}
  </div>;
  if (empty) return <div className="list-state"><Inbox size={24} /><p>Belum ada data untuk ditampilkan.</p></div>;
  return children;
}

export function Pagination({ page, totalPages, onChange }: {
  page: number; totalPages: number; onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  return <nav className="pagination" aria-label="Halaman data">
    <button className="button button-ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}
      aria-label="Halaman sebelumnya"><ChevronLeft size={17} /></button>
    <span>Halaman {fmtNumber(page)} dari {fmtNumber(totalPages)}</span>
    <button className="button button-ghost" disabled={page >= totalPages} onClick={() => onChange(page + 1)}
      aria-label="Halaman berikutnya"><ChevronRight size={17} /></button>
  </nav>;
}

export function ProgressBar({ value }: { value: number }) {
  const percentage = Math.min(100, Math.max(0, value));
  return <progress aria-label="Progres" className="progress-bar" value={percentage} max={100} />;
}

const statuses: Record<string, [string, string]> = {
  on_track: ["Berjalan", "teal"], delayed: ["Terlambat", "red"], completed: ["Selesai", "teal"],
  not_started: ["Belum mulai", "neutral"], pending: ["Belum mulai", "neutral"], in_progress: ["Dalam proses", "blue"],
  approved: ["Disetujui", "teal"], pending_pm: ["Menunggu verifikasi", "gold"], revision: ["Perlu revisi", "gold"],
  open: ["Terbuka", "gold"], resolved: ["Selesai", "teal"], fixing: ["Perbaikan", "gold"], verified: ["Terverifikasi", "teal"],
  paid: ["Lunas", "teal"], upcoming: ["Akan datang", "neutral"], due_soon: ["Segera jatuh tempo", "gold"],
  requested: ["Diminta", "gold"], confirmed: ["Dikonfirmasi", "teal"], cancelled: ["Dibatalkan", "red"],
  low: ["Rendah", "neutral"], medium: ["Sedang", "gold"], high: ["Tinggi", "red"],
  active: ["Aktif", "teal"], inactive: ["Nonaktif", "neutral"], archived: ["Diarsipkan", "neutral"],
  draft: ["Draf", "neutral"], available: ["Tersedia", "neutral"], cash: ["Tunai", "teal"], kpr: ["KPR", "blue"],
  inhouse: ["In-house", "gold"],
};
export function StatusBadge({ status }: { status: string }) {
  const [label, tone] = statuses[status] ?? [status.replaceAll("_", " "), "neutral"];
  return <span className={`status-badge status-${tone}`}>{label}</span>;
}
