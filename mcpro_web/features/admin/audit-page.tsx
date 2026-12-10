"use client";

import Link from "next/link";
import { useState } from "react";
import { DatePicker, Field, ListState, PageHeading, Pagination, Panel } from "@/components/ui";
import { useDebounce, useList } from "@/lib/apiClient";
import { fmtDate } from "@/lib/format";
import type { AuditLog, Profile, Project } from "@/lib/models";

const entityLabels: Record<string, string> = {
  project: "Proyek", cluster: "Cluster / blok", unit_type: "Tipe unit", unit: "Unit", progress_update: "Update progres",
  milestone_template: "Template milestone", user: "Pengguna", invitation: "Undangan buyer",
  announcement: "Pengumuman", ticket: "Tiket", document: "Dokumen", site_visit: "Kunjungan lokasi",
};

export function AuditPage() {
  const [actorId, setActorId] = useState("");
  const [entityName, setEntityName] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebounce(query.trim());
  const users = useList<Profile>("/users", { limit: 100, sortBy: "name" });
  const projects = useList<Project>("/projects", { limit: 100 });
  const rows = useList<AuditLog>("/audit-logs", { actorId, entityName, from, to, search, page, limit: 20, sortBy: "createdAt", sortOrder: "desc" });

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
                  <td>{entry.before !== undefined || entry.after !== undefined ? (
                    <details>
                      <summary>Lihat perubahan</summary>
                      {entry.before !== undefined && <><strong>Sebelum</strong><pre className="admin-audit-detail">{JSON.stringify(entry.before, null, 2)}</pre></>}
                      {entry.after !== undefined && <><strong>Sesudah</strong><pre className="admin-audit-detail">{JSON.stringify(entry.after, null, 2)}</pre></>}
                    </details>
                  ) : <span title={entry.entityId}>—</span>}</td>
                </tr>;
              })}</tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={rows.pagination?.totalPages ?? 1} onChange={setPage} />
        </ListState>
      </Panel>
    </div>
  );
}
