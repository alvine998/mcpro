"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Activity, ArrowDownToLine, ArrowRight, Bell, Building2, CalendarClock, CircleCheck,
  Clock3, MapPin, TriangleAlert, type LucideIcon,
} from "lucide-react";
import { ListState, Panel } from "@/components/ui";
import { useData, useList, mutate } from "@/lib/apiClient";
import { fmtDate, fmtNumber } from "@/lib/format";
import type { Notification, Profile, Project, Unit } from "@/lib/models";
import { downloadReport } from "@/features/operations/report-download";
import { formatPercent, SalesChart, ScheduleChart } from "./charts";
import { PortfolioMap } from "./portfolio-map";
import { WeeklyReport } from "./weekly-report";
import type { CurvePoint, DelayRanking, PortfolioMapData, PortfolioSummary, SalesMetric } from "./models";
import styles from "./owner.module.css";

const projectUrl = (projectId: string) => `/units?projectId=${encodeURIComponent(projectId)}`;
const unitUrl = (unitId: string) => `/units/${encodeURIComponent(unitId)}`;
const notificationEvent = "midland:notifications-changed";

function DashboardHero({ user, overview }: { user: Profile; overview: boolean }) {
  return (
    <section className={styles.hero}>
      <div className={styles.heroContent}>
        <p>{overview ? "MIDLAND PROPERTI" : "DASHBOARD EKSEKUTIF"}</p>
        <h1>{overview ? `Selamat datang, ${user.name.trim().split(/\s+/)[0]}` : "Ringkasan portofolio"}</h1>
        <span>{overview
          ? "Pantau progres pembangunan dan jadwal unit di proyek Anda."
          : "Pantau progres, keterlambatan, dan kesiapan pembangunan di seluruh proyek."}</span>
        <Link className="button button-primary" href="/projects">
          Lihat proyek <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

function MetricCard({ icon: Icon, tone, label, children }: {
  icon: LucideIcon; tone: "gold" | "blue" | "teal" | "rose" | "violet"; label: string; children: ReactNode;
}) {
  return (
    <article className={styles.kpiCard}>
      <div className={styles.metricIcon} data-tone={tone}><Icon size={20} aria-hidden="true" /></div>
      <p>{label}</p>
      <strong>{children}</strong>
    </article>
  );
}

function useNotifications(limit = 6, projectId?: string) {
  const query = useList<Notification>("/notifications", { limit, projectId: projectId || undefined });
  const { reload } = query;
  useEffect(() => {
    window.addEventListener(notificationEvent, reload);
    return () => window.removeEventListener(notificationEvent, reload);
  }, [reload]);
  return query;
}

function NotificationRows({ notifications, projects }: { notifications: Notification[]; projects: Project[] }) {
  return (
    <ul className={styles.alertList}>
      {notifications.map((row) => {
        const href = row.unitId ? unitUrl(row.unitId) : row.projectId ? projectUrl(row.projectId) : undefined;
        const timezone = projects.find((project) => project.id === row.projectId)?.timezone;
        const warning = row.severity === "warning" || row.severity === "critical";
        const Icon = warning ? TriangleAlert : Bell;
        const message = (
          <>
            <span className={styles.alertTitle}>{row.title}</span>
            <span className={styles.alertBody}>{row.body}</span>
            <time dateTime={row.createdAt}>{fmtDate(row.createdAt, timezone, true)}</time>
          </>
        );
        return (
          <li key={row.id} className={styles.alertRow}>
            <span className={styles.alertIcon} data-warning={warning}><Icon size={16} aria-hidden="true" /></span>
            {href ? <Link href={href} className={styles.alertText}>{message}</Link> : <div className={styles.alertText}>{message}</div>}
            {!row.read && <span className={styles.unread} aria-label="Belum dibaca" />}
          </li>
        );
      })}
    </ul>
  );
}

export function NotificationDropdown() {
  const wrapper = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const dropdownId = useId();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const notifications = useNotifications();
  const projects = useList<Project>(open ? "/projects" : null, { limit: 100 });
  const hasUnread = notifications.data.some((row) => !row.read);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function markRead() {
    setSaving(true);
    try {
      await mutate("post", "/notifications/read-all");
      window.dispatchEvent(new Event(notificationEvent));
    } catch {
      // The API client displays the operation error.
    } finally {
      setSaving(false);
    }
  }

  return (
    <div ref={wrapper} className={styles.dropdown}>
      <button ref={toggle} type="button" className={styles.bellButton} aria-label="Notifikasi" aria-expanded={open}
        aria-controls={dropdownId} onClick={() => setOpen((value) => !value)}>
        <Bell size={19} aria-hidden="true" />
        {hasUnread && <span className={styles.bellDot} />}
      </button>
      {open && (
        <section id={dropdownId} aria-label="Daftar notifikasi" className={styles.dropdownPanel}
          onClick={(event) => { if ((event.target as Element).closest("a")) setOpen(false); }}>
          <header>
            <h2>Notifikasi</h2>
            {hasUnread && <button type="button" className="button button-ghost" onClick={markRead} disabled={saving}>
              {saving ? "Memproses…" : "Tandai telah dibaca"}
            </button>}
          </header>
          <ListState loading={notifications.loading} error={notifications.error} empty={!notifications.data.length} onRetry={notifications.reload}>
            <NotificationRows notifications={notifications.data} projects={projects.data} />
          </ListState>
        </section>
      )}
    </div>
  );
}

function Alerts({ projects, projectId, owner = false }: { projects: Project[]; projectId?: string; owner?: boolean }) {
  const notifications = useNotifications(4, projectId);
  return (
    <Panel title={owner ? "Notifikasi eskalasi" : "Aktivitas terbaru"} className={styles.alertPanel}>
      <ListState loading={notifications.loading} error={notifications.error} empty={!notifications.data.length} onRetry={notifications.reload}>
        <NotificationRows notifications={notifications.data} projects={projects} />
      </ListState>
    </Panel>
  );
}

export function InternalOverview({ user }: { user: Profile }) {
  const projects = useList<Project>("/projects", { limit: 100 });
  const units = useList<Unit>("/units", { limit: 6, sortBy: "lastUpdatedAt", sortOrder: "desc" });
  const completed = useList<Unit>("/units", { limit: 1, scheduleStatus: "completed" });
  const delayed = useList<Unit>("/units", { limit: 1, scheduleStatus: "delayed" });
  const total = (query: typeof units) => query.loading || query.error ? "—" : fmtNumber(query.pagination?.total ?? query.data.length);

  return (
    <div className={styles.dashboard}>
      <DashboardHero user={user} overview />
      <div className={styles.metrics} aria-label="Ringkasan proyek">
        <MetricCard icon={Building2} tone="gold" label="Proyek">{projects.loading || projects.error ? "—" : fmtNumber(projects.pagination?.total ?? projects.data.length)}</MetricCard>
        <MetricCard icon={Activity} tone="blue" label="Unit dipantau">{total(units)}</MetricCard>
        <MetricCard icon={CircleCheck} tone="teal" label="Unit selesai">{total(completed)}</MetricCard>
        <MetricCard icon={Clock3} tone="rose" label="Unit terlambat">{total(delayed)}</MetricCard>
      </div>
      <div className={styles.primaryGrid}>
        <Panel title="Progres unit terbaru" actions={<Link className={styles.actionLink} href="/units">Lihat semua <ArrowRight size={15} aria-hidden="true" /></Link>}>
          <ListState loading={units.loading} error={units.error} empty={!units.data.length} onRetry={units.reload}>
            <div className={styles.chartLegend}>
              <span><i className={styles.actualDot} /> Aktual</span>
              <span><i className={styles.plannedDot} /> Rencana</span>
            </div>
            <div className={styles.benchmarkRows}>
              {units.data.map((unit) => (
                <div className={styles.benchmarkRow} key={unit.id}>
                  <Link className={styles.unitLabel} href={unitUrl(unit.id)}>
                    <strong>{unit.code}</strong>
                    <span>{unit.projectName ?? projects.data.find((project) => project.id === unit.projectId)?.name}</span>
                  </Link>
                  <div className={styles.benchmarkTrack} title={`Rencana ${formatPercent(unit.plannedProgress)}`}>
                    <progress max={100} value={unit.overallProgress} aria-label={`Progres aktual ${unit.code}`} />
                    <span style={{ left: `${unit.plannedProgress}%` }} />
                  </div>
                  <strong>{formatPercent(unit.overallProgress)}</strong>
                </div>
              ))}
            </div>
          </ListState>
        </Panel>
        <Alerts projects={projects.data} />
      </div>
      <Panel title="Proyek dalam cakupan akun" actions={<Link className={styles.actionLink} href="/projects">Daftar proyek <ArrowRight size={15} aria-hidden="true" /></Link>}>
        <ListState loading={projects.loading} error={projects.error} empty={!projects.data.length} onRetry={projects.reload}>
          <div className={styles.projectGrid}>
            {projects.data.slice(0, 6).map((project) => (
              <Link href={projectUrl(project.id)} key={project.id} className={styles.projectCard}>
                <MapPin size={18} aria-hidden="true" />
                <div>
                  <strong>{project.name}</strong>
                  <span>{project.address}</span>
                </div>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </ListState>
      </Panel>
    </div>
  );
}

function DelayTable({ ranking }: { ranking: DelayRanking }) {
  return (
    <div className={styles.delayRows}>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Unit</th><th>Kontraktor</th><th>Deviasi progres</th><th>Terlambat</th></tr></thead>
          <tbody>
            {ranking.units.map((unit) => (
              <tr key={unit.id}>
                <td><Link className={styles.link} href={unitUrl(unit.id)}>{unit.code}</Link><span className={styles.tableSubtitle}>{unit.projectName}</span></td>
                <td>{unit.contractorName || "—"}</td>
                <td>{fmtNumber(unit.overallProgress - unit.plannedProgress, 1)} poin</td>
                <td><strong className={styles.danger}>{fmtNumber(unit.delayDays)} hari</strong></td>
              </tr>
            ))}
            {!ranking.units.length && <tr><td colSpan={4}>Tidak ada unit terlambat.</td></tr>}
          </tbody>
        </table>
      </div>
      {!!ranking.contractors.length && (
        <div className={styles.contractorRanking}>
          <h3>Ranking kontraktor</h3>
          {ranking.contractors.map((contractor, index) => (
            <div key={contractor.name}>
              <span>{index + 1}</span>
              <div><strong>{contractor.name}</strong><span>{fmtNumber(contractor.delayedUnits)} unit terlambat · deviasi rerata {fmtNumber(contractor.averageDeviation, 1)} poin</span></div>
              <strong className={styles.danger}>{fmtNumber(contractor.maxDelayDays)} hari</strong>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ProjectMapPanel({ projectId, onProjectChange }: { projectId: string; onProjectChange: (id: string) => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const maps = useData<PortfolioMapData>(nearViewport ? "/owner/heatmap" : null, { projectId: projectId || undefined });

  useEffect(() => {
    if (!panel.current || nearViewport) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setNearViewport(true);
        observer.disconnect();
      }
    }, { rootMargin: "200px" });
    observer.observe(panel.current);
    return () => observer.disconnect();
  }, [nearViewport]);

  return (
    <Panel title="Peta proyek dan status unit">
      <div ref={panel}>
        <ListState loading={!nearViewport || maps.loading} error={maps.error} empty={!maps.data} onRetry={maps.reload}>
          {maps.data && <PortfolioMap data={maps.data} projectId={projectId} onProjectChange={onProjectChange} />}
        </ListState>
      </div>
    </Panel>
  );
}

export function OwnerDashboard({ user }: { user: Profile }) {
  const [projectId, setProjectId] = useState("");
  const [downloading, setDownloading] = useState(false);
  const summary = useData<PortfolioSummary>("/owner/portfolio-summary");
  const projects = useList<Project>("/projects", { limit: 100 });
  const selected = summary.data?.projects.find((project) => project.projectId === projectId);
  const chartProjectId = projectId || summary.data?.projects[0]?.projectId || "";
  const chartProjectName = summary.data?.projects.find((project) => project.projectId === chartProjectId)?.projectName || "";
  const metrics = projectId ? selected : summary.data;
  const delay = useData<DelayRanking>("/owner/delayed-units", { projectId: projectId || undefined, limit: 10 });
  const curve = useList<CurvePoint>(chartProjectId ? `/owner/s-curve/${encodeURIComponent(chartProjectId)}` : null, { limit: 104 });
  const sales = useList<SalesMetric>("/owner/sales-progress", { projectId: projectId || undefined });
  const delayedUrl = projectId ? `/delays?projectId=${encodeURIComponent(projectId)}` : "/delays";

  async function downloadWeekly() {
    setDownloading(true);
    try {
      await downloadReport("pdf", { projectId: projectId || undefined }, "/owner/weekly-report");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className={styles.dashboard}>
      <DashboardHero user={user} overview={false} />
      <div className={styles.toolbar}>
        <label>
          <span>Cakupan proyek</span>
          <select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
            <option value="">Seluruh portofolio</option>
            {summary.data?.projects.map((project) => <option key={project.projectId} value={project.projectId}>{project.projectName}</option>)}
          </select>
        </label>
        {projectId && <Link className="button button-ghost" href={projectUrl(projectId)}>Telusuri unit <ArrowRight size={16} aria-hidden="true" /></Link>}
        <button type="button" className="button button-ghost" disabled={downloading} onClick={downloadWeekly}>
          <ArrowDownToLine size={16} aria-hidden="true" /> {downloading ? "Menyiapkan laporan…" : "Unduh laporan mingguan"}
        </button>
      </div>
      <ListState loading={summary.loading} error={summary.error} empty={!metrics} onRetry={summary.reload}>
        {metrics && (
          <div className={styles.metrics} aria-label="Indikator portofolio">
            <MetricCard icon={Building2} tone="gold" label={selected ? "Proyek terpilih" : "Jumlah proyek"}>
              {selected?.projectCode || (selected ? "1" : fmtNumber(summary.data?.projectCount ?? 0))}
            </MetricCard>
            <MetricCard icon={Activity} tone="blue" label="Total unit">{fmtNumber(metrics.totalUnits)}</MetricCard>
            <MetricCard icon={CalendarClock} tone="violet" label="Rata-rata progres">{formatPercent(metrics.averageProgress)}</MetricCard>
            <MetricCard icon={CircleCheck} tone="teal" label="Unit selesai">{fmtNumber(metrics.completedUnits)}</MetricCard>
            <MetricCard icon={Clock3} tone="rose" label="Unit terlambat">{fmtNumber(metrics.delayedUnits)}</MetricCard>
          </div>
        )}
      </ListState>
      <div className={styles.primaryGrid}>
        <Panel title="Kurva progres mingguan" actions={chartProjectName && <span className={styles.panelContext}>{chartProjectName}</span>}>
          <ListState loading={summary.loading || curve.loading} error={summary.error || curve.error} empty={!curve.data.length} onRetry={() => { summary.reload(); curve.reload(); }}>
            <ScheduleChart key={chartProjectId} points={curve.data} projectName={chartProjectName} />
          </ListState>
        </Panel>
        <Alerts projects={projects.data} projectId={projectId} owner />
      </div>
      <Panel title="Keterlambatan tertinggi" actions={<Link className={styles.actionLink} href={delayedUrl}>Telusuri unit <ArrowRight size={15} aria-hidden="true" /></Link>}>
        <ListState loading={delay.loading} error={delay.error} empty={!delay.data} onRetry={delay.reload}>
          {delay.data && <DelayTable ranking={delay.data} />}
        </ListState>
      </Panel>
      <div className={styles.primaryGrid}>
        <ProjectMapPanel projectId={projectId} onProjectChange={setProjectId} />
        <Panel title="Penjualan dan kesiapan unit">
          <ListState loading={sales.loading} error={sales.error} empty={!sales.data.length} onRetry={sales.reload}>
            <SalesChart rows={sales.data} />
          </ListState>
        </Panel>
      </div>
      <WeeklyReport email={user.email} phone={user.phone} />
    </div>
  );
}
