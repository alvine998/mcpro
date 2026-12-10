"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { DatePicker, Field, ListState, PageHeading, Pagination, Panel, StatusBadge } from "@/components/ui";
import { mutate, useList } from "@/lib/apiClient";
import { fmtDate, fmtNumber } from "@/lib/format";
import { AdminDialog } from "./admin-dialog";
import { roles } from "./model";
import { UnitImport } from "./unit-import";

type Resource = "projects" | "clusters" | "unit-types" | "units" | "users";
type Value = string | number | boolean | string[] | null | undefined;
type Row = Record<string, Value> & { id: string };

interface Option {
  value: string;
  label: string;
}

const config = {
  projects: {
    title: "Proyek", singular: "proyek", searchExample: "Contoh Midland Park atau MDP", description: "Kelola lokasi, zona waktu, dan identitas proyek.",
    columns: [["code", "Kode"], ["name", "Nama proyek"], ["address", "Alamat"], ["timezone", "Zona waktu"], ["totalUnits", "Unit"]],
  },
  clusters: {
    title: "Cluster & Blok", singular: "cluster/blok", searchExample: "Contoh Akasia atau blok A", description: "Kelompokkan unit berdasarkan cluster dan blok dalam proyek.",
    columns: [["clusterName", "Cluster"], ["blockName", "Blok"], ["projectId", "Proyek"]],
  },
  "unit-types": {
    title: "Tipe Unit", singular: "tipe unit", searchExample: "Contoh Tipe 60", description: "Atur luas tanah, luas bangunan, dan spesifikasi unit.",
    columns: [["name", "Tipe"], ["projectId", "Proyek"], ["landAreaM2", "LT (m²)"], ["buildingAreaM2", "LB (m²)"], ["specs", "Spesifikasi"]],
  },
  units: {
    title: "Unit", singular: "unit", searchExample: "Contoh A-01", description: "Kelola data unit atau impor beberapa unit sekaligus.",
    columns: [["code", "Kode unit"], ["projectId", "Proyek"], ["clusterId", "Cluster / blok"], ["unitTypeId", "Tipe"], ["scheduleStatus", "Status jadwal"], ["estimatedHandover", "Rencana serah terima"]],
  },
  users: {
    title: "Pengguna & Akses", singular: "pengguna", searchExample: "Nama atau email pengguna", description: "Kelola akun, peran, dan akses pengguna ke proyek.",
    columns: [["name", "Nama"], ["email", "Email"], ["phone", "Nomor HP"], ["role", "Peran"], ["projectIds", "Cakupan proyek"], ["active", "Status akun"]],
  },
} as const;

const projectZoneOptions = [
  { value: "Asia/Jakarta", label: "WIB (UTC+7)" },
  { value: "Asia/Makassar", label: "WITA (UTC+8)" },
  { value: "Asia/Jayapura", label: "WIT (UTC+9)" },
];

function fieldText(row: Row | null, key: string) {
  const value = row?.[key];
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function optionsFor(rows: Row[], label: (row: Row) => string): Option[] {
  return rows.map((row) => ({ value: row.id, label: label(row) }));
}

function Select({ label, name, value, options, onChange, required = true, empty = `Pilih ${label.toLocaleLowerCase("id")}`, disabled = false }: {
  label: string; name: string; value?: string; options: Option[]; onChange?: (value: string) => void;
  required?: boolean; empty?: string; disabled?: boolean;
}) {
  return (
    <Field label={label}>
      <select
        name={name}
        required={required}
        disabled={disabled}
        value={onChange ? value : undefined}
        defaultValue={onChange ? undefined : value ?? ""}
        onChange={onChange ? (event) => onChange(event.target.value) : undefined}
      >
        <option value="">{empty}</option>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </Field>
  );
}

function Editor({ resource, row, projects, initialProject, onClose, onSaved }: {
  resource: Resource; row: Row | null; projects: Option[]; initialProject: string;
  onClose: () => void; onSaved: () => void;
}) {
  const [projectId, setProjectId] = useState(fieldText(row, "projectId") || initialProject);
  const [clusterId, setClusterId] = useState(fieldText(row, "clusterId"));
  const [unitTypeId, setUnitTypeId] = useState(fieldText(row, "unitTypeId"));
  const [estimatedHandover, setEstimatedHandover] = useState(fieldText(row, "estimatedHandover").slice(0, 10));
  const [latitude, setLatitude] = useState(fieldText(row, "latitude"));
  const [longitude, setLongitude] = useState(fieldText(row, "longitude"));
  const [busy, setBusy] = useState(false);
  const clusters = useList<Row>(resource === "units" && projectId ? "/clusters" : null, { projectId, limit: 100 });
  const types = useList<Row>(resource === "units" && projectId ? "/unit-types" : null, { projectId, limit: 100 });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const body: Record<string, Value> = Object.fromEntries(
      Array.from(values.entries(), ([key, value]) => [key, String(value).trim()]),
    );

    if (resource === "users") {
      body.projectIds = values.getAll("projectIds").map(String);
      body.active = values.has("active");
    }
    if (resource === "units") body.estimatedHandover = estimatedHandover || null;
    for (const key of ["latitude", "longitude", "landAreaM2", "buildingAreaM2"]) {
      if (key in body) body[key] = body[key] === "" ? null : Number(body[key]);
    }

    setBusy(true);
    try {
      await mutate(row ? "put" : "post", `/${resource}${row ? `/${encodeURIComponent(row.id)}` : ""}`, body);
      onSaved();
      onClose();
    } catch {
      setBusy(false);
    }
  }

  const field = (label: string, name: string, placeholder: string, props: { type?: string; step?: string; min?: string; max?: string; required?: boolean } = {}) => (
    <Field label={label}>
      <input name={name} placeholder={placeholder} defaultValue={fieldText(row, name)} required {...props} />
    </Field>
  );

  return (
    <AdminDialog title={`${row ? "Edit" : "Tambah"} ${config[resource].singular}`} onClose={onClose} busy={busy}>
      <form onSubmit={submit}>
        <div className="form-grid">
          {(resource === "projects" || resource === "units") && field(resource === "units" ? "Kode unit" : "Kode proyek", "code", resource === "units" ? "Contoh A-01" : "Contoh MDP")}
          {resource === "projects" && <>
            {field("Nama proyek", "name", "Contoh Midland Park Residence")}
            <Field label="Alamat proyek"><textarea name="address" placeholder="Contoh Jl. Raya Serpong, Tangerang Selatan" required defaultValue={fieldText(row, "address")} rows={3} /></Field>
            <Select name="timezone" label="Zona waktu proyek" options={projectZoneOptions} value={fieldText(row, "timezone") || "Asia/Jakarta"} />
          </>}
          {resource !== "projects" && resource !== "users" && (
            <Select name="projectId" label="Proyek" value={projectId} options={projects} onChange={(id) => {
              setProjectId(id);
              setClusterId("");
              setUnitTypeId("");
            }} />
          )}
          {resource === "clusters" && <>
            {field("Nama cluster", "clusterName", "Contoh Akasia")}
            {field("Nama blok", "blockName", "Contoh A")}
          </>}
          {resource === "unit-types" && <>
            {field("Nama tipe", "name", "Contoh Tipe 60")}
            {field("Luas tanah (m²)", "landAreaM2", "Contoh 90", { type: "number", min: "0.01", step: "0.01" })}
            {field("Luas bangunan (m²)", "buildingAreaM2", "Contoh 60", { type: "number", min: "0.01", step: "0.01" })}
            <Field label="Spesifikasi"><textarea name="specs" placeholder="Contoh Dua lantai, tiga kamar tidur" defaultValue={fieldText(row, "specs")} rows={4} /></Field>
          </>}
          {resource === "units" && <>
            <Select
              name="clusterId" label="Cluster / blok" value={clusterId} onChange={setClusterId}
              options={optionsFor(clusters.data, (option) => `${option.clusterName} / ${option.blockName}`)} disabled={!projectId || clusters.loading}
            />
            <Select name="unitTypeId" label="Tipe unit" value={unitTypeId} onChange={setUnitTypeId} options={optionsFor(types.data, (option) => fieldText(option, "name"))} disabled={!projectId || types.loading} />
            <DatePicker label="Rencana serah terima" value={estimatedHandover} onChange={setEstimatedHandover} />
            {(clusters.error || types.error) && <p className="admin-form-error" role="alert">{clusters.error || types.error}</p>}
          </>}
          {(resource === "projects" || resource === "units") && <>
            <Field label="Lintang" help="Contoh −6,373812 ditulis −6.373812">
              <input name="latitude" type="number" placeholder="-6.373812" min="-90" max="90" step="any" value={latitude} required={resource === "projects" || Boolean(longitude)} onChange={(event) => setLatitude(event.target.value)} />
            </Field>
            <Field label="Bujur">
              <input name="longitude" type="number" placeholder="106.723500" min="-180" max="180" step="any" value={longitude} required={resource === "projects" || Boolean(latitude)} onChange={(event) => setLongitude(event.target.value)} />
            </Field>
            {latitude && longitude && Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude)) &&
              <a href={`https://www.openstreetmap.org/?mlat=${encodeURIComponent(latitude)}&mlon=${encodeURIComponent(longitude)}#map=17/${encodeURIComponent(latitude)}/${encodeURIComponent(longitude)}`} target="_blank" rel="noreferrer">Periksa titik di OpenStreetMap</a>}
          </>}
          {resource === "users" && <>
            {field("Nama lengkap", "name", "Contoh Andini Pratama")}
            {field("Email", "email", "nama@perusahaan.co.id", { type: "email" })}
            {field("Nomor HP", "phone", "Contoh 081234567890", { type: "tel", required: false })}
            <Select name="role" label="Peran" value={fieldText(row, "role")} options={roles.map(([value, label]) => ({ value, label }))} />
            <fieldset className="admin-wide">
              <legend>Akses proyek</legend>
              <div className="admin-checks">{projects.map((project) => (
                <label className="admin-check" key={project.value}>
                  <input type="checkbox" name="projectIds" value={project.value} defaultChecked={Array.isArray(row?.projectIds) && row.projectIds.includes(project.value)} />
                  {project.label}
                </label>
              ))}</div>
              <small className="muted">Admin dan Owner memakai cakupan portofolio. Pilih proyek yang ditangani untuk peran lainnya.</small>
            </fieldset>
            <label className="admin-check admin-wide"><input type="checkbox" name="active" defaultChecked={row?.active !== false} /> Akun aktif</label>
          </>}
        </div>
        <div className="admin-actions admin-actions-end">
          <button className="button button-ghost" disabled={busy} type="button" onClick={onClose}>Batal</button>
          <button className="button button-primary" disabled={busy || (resource === "units" && (!clusterId || !unitTypeId))} type="submit">
            {busy ? "Menyimpan…" : "Simpan"}
          </button>
        </div>
      </form>
    </AdminDialog>
  );
}

export function MasterPage({ resource }: { resource: Resource }) {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [projectId, setProjectId] = useState("");
  const [sortOrder, setSortOrder] = useState("asc");
  const [editor, setEditor] = useState<{ row: Row | null } | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const settings = config[resource];
  const records = useList<Row>(`/${resource}`, {
    page, limit: 15, search, projectId, sortBy: settings.columns[0][0], sortOrder,
  });
  const projects = useList<Row>(resource === "projects" ? null : "/projects", { limit: 100 });
  const clusters = useList<Row>(resource === "units" ? "/clusters" : null, { limit: 100, projectId });
  const types = useList<Row>(resource === "units" ? "/unit-types" : null, { limit: 100, projectId });
  const projectOptions = optionsFor(projects.data, (project) => fieldText(project, "name"));

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    try {
      await mutate("delete", `/${resource}/${encodeURIComponent(deleting.id)}`);
      if (records.data.length === 1 && page > 1) setPage(page - 1);
      else records.reload();
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  }

  function renderCell(row: Row, key: string) {
    const value = row[key];
    if (key === "projectId") return fieldText(row, "projectName") || projectOptions.find((option) => option.value === value)?.label || value;
    if (key === "clusterId") {
      const cluster = clusters.data.find((item) => item.id === value);
      if (row.clusterName && row.blockName) return `${row.clusterName} / ${row.blockName}`;
      return cluster ? `${cluster.clusterName} / ${cluster.blockName}` : value;
    }
    if (key === "unitTypeId") return fieldText(row, "unitType") || types.data.find((item) => item.id === value)?.name || value;
    if (key === "code" && resource === "units") return <Link href={`/units/${encodeURIComponent(row.id)}`}>{String(value)}</Link>;
    if (key === "role") return roles.find(([role]) => role === value)?.[1] ?? value;
    if (key === "projectIds") {
      if (row.role === "admin" || row.role === "owner") return "Semua proyek";
      return Array.isArray(value) ? value.map((id) => projectOptions.find((option) => option.value === id)?.label || id).join(", ") : "—";
    }
    if (key === "active") return value === false ? "Nonaktif" : "Aktif";
    if (key === "timezone") return projectZoneOptions.find((option) => option.value === value)?.label ?? value;
    if (key === "scheduleStatus") return <StatusBadge status={String(value ?? "pending")} />;
    if (key === "estimatedHandover") return value ? fmtDate(String(value)) : "—";
    if (typeof value === "number") return fmtNumber(value);
    return value || "—";
  }

  return (
    <div className="stack">
      <PageHeading
        title={settings.title} description={settings.description}
        actions={<div className="admin-actions">
          {resource === "units" && <button type="button" className="button" onClick={() => setImportOpen(true)}>Impor Excel/CSV</button>}
          <button type="button" className="button button-primary" onClick={() => setEditor({ row: null })}>Tambah {settings.singular}</button>
        </div>}
      />
      <Panel>
        <form className="filter-bar" onSubmit={(event) => { event.preventDefault(); setSearch(searchInput.trim()); setPage(1); }}>
          <div className="admin-filter-search"><Field label={`Cari ${settings.singular}`}>
            <input type="search" placeholder={settings.searchExample} value={searchInput} onChange={(event) => {
              setSearchInput(event.target.value);
              if (event.target.value === "") { setSearch(""); setPage(1); }
            }} />
          </Field></div>
          {resource !== "projects" && <Select label="Proyek" name="projectId" value={projectId} options={projectOptions} required={false} empty="Semua proyek" onChange={(value) => { setProjectId(value); setPage(1); }} />}
          <Select label="Urutan" name="sortOrder" value={sortOrder} options={[{ value: "asc", label: "A–Z" }, { value: "desc", label: "Z–A" }]} onChange={(value) => { setSortOrder(value); setPage(1); }} />
          <button type="submit" className="button">Cari</button>
        </form>
        <ListState loading={records.loading} error={records.error} empty={!records.data.length} onRetry={records.reload}>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr>{settings.columns.map(([key, label]) => <th key={key} scope="col">{label}</th>)}<th scope="col">Aksi</th></tr></thead>
              <tbody>{records.data.map((row) => (
                <tr key={row.id}>
                  {settings.columns.map(([key]) => <td key={key}>{renderCell(row, key)}</td>)}
                  <td><div className="admin-actions">
                    <button type="button" className="button button-ghost" onClick={() => setEditor({ row })}>Edit</button>
                    <button type="button" className="button button-danger" onClick={() => setDeleting(row)}>Hapus</button>
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={records.pagination?.totalPages ?? 1} onChange={setPage} />
        </ListState>
      </Panel>
      {editor && <Editor resource={resource} row={editor.row} projects={projectOptions} initialProject={projectId} onClose={() => setEditor(null)} onSaved={records.reload} />}
      {deleting && <AdminDialog title={`Hapus ${settings.singular}?`} onClose={() => setDeleting(null)} busy={busy}>
        <p>Hapus <strong>{deleting.name || deleting.code || [deleting.clusterName, deleting.blockName].filter(Boolean).join(" / ")}</strong> dari daftar?</p>
        <div className="admin-actions admin-actions-end">
          <button type="button" className="button button-ghost" onClick={() => setDeleting(null)} disabled={busy}>Batal</button>
          <button type="button" className="button button-danger" disabled={busy} onClick={() => { void remove().catch(() => undefined); }}>{busy ? "Menghapus…" : "Ya, hapus"}</button>
        </div>
      </AdminDialog>}
      {importOpen && <UnitImport projects={projectOptions} initialProject={projectId} onClose={() => setImportOpen(false)} onImported={records.reload} />}
    </div>
  );
}
