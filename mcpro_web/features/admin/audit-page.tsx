"use client";

import Link from "next/link";
import { useState } from "react";
import { DatePicker, Field, ListState, PageHeading, Pagination, Panel } from "@/components/ui";
import { useDebounce, useList } from "@/lib/apiClient";
import { fmtDate, fmtMoney, fmtNumber } from "@/lib/format";
import type { AuditLog, Profile, Project, ProjectTimezone } from "@/lib/models";
import { AdminDialog } from "./admin-dialog";

const entityLabels: Record<string, string> = {
  project: "Proyek", cluster: "Cluster / blok", unit_type: "Tipe unit", unit: "Unit", progress_update: "Update progres",
  milestone_template: "Template milestone", user: "Pengguna", invitation: "Undangan buyer",
  announcement: "Pengumuman", ticket: "Tiket", document: "Dokumen", site_visit: "Kunjungan lokasi",
};

const fieldLabels: Record<string, string> = {
  id: "ID",
  code: "Kode",
  name: "Nama",
  title: "Judul",
  description: "Deskripsi",
  status: "Status",
  role: "Peran",
  email: "Email",
  phone: "Telepon",
  notes: "Catatan",
  comment: "Catatan",
  reason: "Alasan",
  decision: "Keputusan",
  severity: "Tingkat keparahan",
  archived: "Diarsipkan",
  isActive: "Status aktif",
  is_active: "Status aktif",
  overallProgress: "Progres keseluruhan",
  overall_progress: "Progres keseluruhan",
  plannedProgress: "Target rencana",
  planned_progress: "Target rencana",
  progressPercent: "Progres",
  progress_percent: "Progres",
  proposedProgress: "Usulan progres",
  proposed_progress: "Usulan progres",
  milestoneName: "Milestone",
  milestone_name: "Milestone",
  projectId: "Proyek",
  project_id: "Proyek",
  clusterId: "Cluster / blok",
  cluster_id: "Cluster / blok",
  unitTypeId: "Tipe unit",
  unit_type_id: "Tipe unit",
  unitId: "Unit",
  unit_id: "Unit",
  contractorId: "Kontraktor",
  contractor_id: "Kontraktor",
  supervisorId: "Pengawas",
  supervisor_id: "Pengawas",
  buyerId: "Pembeli",
  buyer_id: "Pembeli",
  ownerId: "Pemilik",
  owner_id: "Pemilik",
  baselineStart: "Mulai baseline",
  baseline_start: "Mulai baseline",
  baselineEnd: "Selesai baseline",
  baseline_end: "Selesai baseline",
  scheduledAt: "Jadwal",
  scheduled_at: "Jadwal",
  completedAt: "Selesai pada",
  completed_at: "Selesai pada",
  createdAt: "Dibuat pada",
  created_at: "Dibuat pada",
  updatedAt: "Diperbarui pada",
  updated_at: "Diperbarui pada",
  amount: "Nominal",
  price: "Harga",
  count: "Jumlah",
  stageCount: "Jumlah tahap",
  stage_count: "Jumlah tahap",
};

const valueLabels: Record<string, string> = {
  on_track: "Sesuai rencana",
  delayed: "Terlambat",
  completed: "Selesai",
  pending: "Menunggu",
  not_started: "Belum dimulai",
  approved: "Disetujui",
  revision: "Perlu revisi",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
  open: "Terbuka",
  closed: "Ditutup",
  resolved: "Selesai",
};

const hasAuditValue = (value: unknown) => value !== undefined && value !== null;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function humanizeKey(key: string) {
  if (fieldLabels[key]) return fieldLabels[key];
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : key;
}

function valuesEqual(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

interface FormatContext {
  timezone?: ProjectTimezone;
  userNames: Map<string, string>;
  projectNames: Map<string, string>;
}

function AuditValue({ value, fieldKey = "", ctx }: { value: unknown; fieldKey?: string; ctx: FormatContext }) {
  if (value === undefined || value === null || value === "") {
    return <span className="muted">—</span>;
  }
  if (typeof value === "boolean") {
    return <span>{value ? "Ya" : "Tidak"}</span>;
  }
  if (typeof value === "number") {
    const lower = fieldKey.toLowerCase();
    if (lower.includes("progress") || lower.includes("percent") || lower.includes("weight")) {
      return <span>{fmtNumber(value, 1)}%</span>;
    }
    if (lower.includes("amount") || lower.includes("price") || lower.includes("nominal") || lower.includes("total")) {
      return <span>{fmtMoney(value)}</span>;
    }
    return <span>{fmtNumber(value, 2)}</span>;
  }
  if (typeof value === "string") {
    const lower = fieldKey.toLowerCase();
    if ((lower.endsWith("id") || lower.endsWith("_id")) && !lower.includes("project")) {
      const userName = ctx.userNames.get(value);
      if (userName) return <span>{userName}</span>;
    }
    if (lower === "projectid" || lower === "project_id") {
      const projectName = ctx.projectNames.get(value);
      if (projectName) return <span>{projectName}</span>;
    }
    if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}.*)?$/.test(value)) {
      return <span>{fmtDate(value, ctx.timezone, value.includes("T"))}</span>;
    }
    if (valueLabels[value]) {
      return <span>{valueLabels[value]}</span>;
    }
    return <span className="admin-audit-text">{value}</span>;
  }
  if (Array.isArray(value)) {
    if (!value.length) return <span className="muted">Tidak ada data</span>;
    const allPrimitive = value.every((item) => !isPlainObject(item) && !Array.isArray(item));
    if (allPrimitive) {
      return (
        <ul className="admin-audit-list">
          {value.map((item, idx) => (
            <li key={idx}><AuditValue value={item} ctx={ctx} /></li>
          ))}
        </ul>
      );
    }
    return (
      <div className="admin-audit-nested-group">
        {value.map((item, idx) => (
          <div key={idx} className="admin-audit-nested-card">
            <AuditValue value={item} ctx={ctx} />
          </div>
        ))}
      </div>
    );
  }
  if (isPlainObject(value)) {
    const entries = Object.entries(value);
    if (!entries.length) return <span className="muted">—</span>;
    return (
      <dl className="admin-audit-nested">
        {entries.map(([key, item]) => (
          <div key={key} className="admin-audit-nested-row">
            <dt>{humanizeKey(key)}</dt>
            <dd><AuditValue value={item} fieldKey={key} ctx={ctx} /></dd>
          </div>
        ))}
      </dl>
    );
  }
  return <span>{String(value)}</span>;
}

function AuditComparison({ entry, ctx }: { entry: AuditLog; ctx: FormatContext }) {
  const hasBefore = hasAuditValue(entry.before);
  const hasAfter = hasAuditValue(entry.after);

  if (isPlainObject(entry.before) && isPlainObject(entry.after)) {
    const beforeObj = entry.before;
    const afterObj = entry.after;
    const keys = Array.from(new Set([...Object.keys(beforeObj), ...Object.keys(afterObj)]));
    const sortedKeys = [
      ...keys.filter((key) => !valuesEqual(beforeObj[key], afterObj[key])),
      ...keys.filter((key) => valuesEqual(beforeObj[key], afterObj[key])),
    ];

    return (
      <div className="admin-audit-table-wrap">
        <table className="admin-audit-table">
          <thead>
            <tr>
              <th>Atribut</th>
              <th>Sebelum</th>
              <th>Sesudah</th>
            </tr>
          </thead>
          <tbody>
            {sortedKeys.map((key) => {
              const beforeVal = beforeObj[key];
              const afterVal = afterObj[key];
              const changed = !valuesEqual(beforeVal, afterVal);
              return (
                <tr key={key} className={changed ? "admin-audit-row-changed" : undefined}>
                  <td className="admin-audit-attr">
                    <span>{humanizeKey(key)}</span>
                    {changed && <span className="admin-audit-badge">Berubah</span>}
                  </td>
                  <td className={changed ? "admin-audit-cell-before" : undefined}>
                    <AuditValue value={beforeVal} fieldKey={key} ctx={ctx} />
                  </td>
                  <td className={changed ? "admin-audit-cell-after" : undefined}>
                    <AuditValue value={afterVal} fieldKey={key} ctx={ctx} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  const singleSections: Array<{ label: string; data: unknown; tone: "before" | "after" }> = [];
  if (hasBefore) singleSections.push({ label: "Sebelum", data: entry.before, tone: "before" });
  if (hasAfter) singleSections.push({ label: "Sesudah", data: entry.after, tone: "after" });

  return (
    <div className="stack">
      {singleSections.map((section) => (
        <section key={section.label} className="admin-audit-section">
          <h3 className="admin-audit-section-title">{section.label}</h3>
          {isPlainObject(section.data) ? (
            <div className="admin-audit-table-wrap">
              <table className="admin-audit-table">
                <thead>
                  <tr>
                    <th>Atribut</th>
                    <th>Nilai</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(section.data).map(([key, val]) => (
                    <tr key={key}>
                      <td className="admin-audit-attr">{humanizeKey(key)}</td>
                      <td className={section.tone === "after" ? "admin-audit-cell-after" : "admin-audit-cell-before"}>
                        <AuditValue value={val} fieldKey={key} ctx={ctx} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="admin-audit-card">
              <AuditValue value={section.data} ctx={ctx} />
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

export function AuditPage() {
  const [actorId, setActorId] = useState("");
  const [entityName, setEntityName] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const search = useDebounce(query.trim());
  const users = useList<Profile>("/users", { limit: 100, sortBy: "name" });
  const projects = useList<Project>("/projects", { limit: 100 });
  const rows = useList<AuditLog>("/audit-logs", { actorId, entityName, from, to, search, page, limit: 20, sortBy: "createdAt", sortOrder: "desc" });
  const userNames = new Map(users.data.map((user) => [user.id, user.name]));
  const projectNames = new Map(projects.data.map((project) => [project.id, project.name]));
  const selectedTimezone = selected ? projects.data.find((project) => project.id === selected.projectId)?.timezone : undefined;

  return (
    <div className="stack">
      <PageHeading title="Log Audit" description="Telusuri perubahan data dan aktivitas pengguna." />
      <Panel>
        <div className="filter-bar">
          <div className="admin-filter-search"><Field label="Cari aktivitas"><input type="search" placeholder="Contoh Membuat unit" value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></Field></div>
          <Field label="Aktor">
            <select value={actorId} onChange={(event) => { setActorId(event.target.value); setPage(1); }}>
              <option value="">Semua aktor</option>
              {users.data.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
            </select>
          </Field>
          <Field label="Entitas">
            <select value={entityName} onChange={(event) => { setEntityName(event.target.value); setPage(1); }}>
              <option value="">Semua entitas</option>
              {Object.entries(entityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <DatePicker label="Dari tanggal" value={from} max={to || undefined} onChange={(value) => { setFrom(value); setPage(1); }} />
          <DatePicker label="Sampai tanggal" value={to} min={from || undefined} onChange={(value) => { setTo(value); setPage(1); }} />
        </div>
        {users.error && <p className="admin-form-error" role="alert">{users.error}</p>}
        <ListState loading={rows.loading} error={rows.error} empty={!rows.data.length} onRetry={rows.reload}>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Waktu</th><th>Aktor</th><th>Aktivitas</th><th>Entitas</th><th>Perubahan</th></tr></thead>
              <tbody>{rows.data.map((entry) => {
                const timezone = projects.data.find((project) => project.id === entry.projectId)?.timezone;
                return <tr key={entry.id}>
                  <td>{fmtDate(entry.createdAt, timezone, true)}</td>
                  <td>{entry.actorName}</td><td>{entry.action}</td>
                  <td>{entry.entityName === "unit"
                    ? <Link href={`/units/${encodeURIComponent(entry.entityId)}`}>Unit</Link>
                    : entityLabels[entry.entityName] ?? entry.entityName}</td>
                  <td>{hasAuditValue(entry.before) || hasAuditValue(entry.after) ? (
                    <button type="button" className="button button-ghost" onClick={() => setSelected(entry)}>
                      Lihat perubahan
                    </button>
                  ) : <span title={entry.entityId}>—</span>}</td>
                </tr>;
              })}</tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={rows.pagination?.totalPages ?? 1} onChange={setPage} />
        </ListState>
      </Panel>
      {selected && (
        <AdminDialog title="Detail Perubahan" onClose={() => setSelected(null)}>
          <div className="stack">
            <div className="admin-audit-meta">
              <div><span className="muted">Aktor</span><strong>{selected.actorName}</strong></div>
              <div><span className="muted">Aktivitas</span><strong>{selected.action}</strong></div>
              <div><span className="muted">Entitas</span><strong>{entityLabels[selected.entityName] ?? selected.entityName}</strong></div>
              <div><span className="muted">Waktu</span><strong>{fmtDate(selected.createdAt, selectedTimezone, true)}</strong></div>
            </div>
            <AuditComparison
              entry={selected}
              ctx={{ timezone: selectedTimezone, userNames, projectNames }}
            />
          </div>
        </AdminDialog>
      )}
    </div>
  );
}
