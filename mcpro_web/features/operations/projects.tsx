"use client";

import { ArrowDownToLine, ArrowLeft, ArrowUpRight, Building2, ChevronRight, FilterX, MapPin } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { DatePicker, Field, ListState, PageHeading, Pagination, Panel, ProgressBar, StatusBadge } from "@/components/ui";
import { useData, useDebounce, useList } from "@/lib/apiClient";
import { fmtDate, fmtNumber, timezoneLabel } from "@/lib/format";
import type { AuditLog, Cluster, Coordinate, Media, Profile, Project, ProjectTimezone, Unit } from "@/lib/models";
import { downloadReport } from "./report-download";

export function ProjectFilter({ value, onChange, required = false }: { value: string; onChange: (id: string) => void; required?: boolean }) {
  const projects = useList<Project>("/projects", { limit: 100, sortBy: "name" });
  return <Field label="Proyek" help={projects.error ?? (projects.loading ? "Memuat proyek…" : undefined)}>
    <select value={value} onChange={(event) => onChange(event.target.value)} required={required} disabled={projects.loading}>
      <option value="">{required ? "Pilih proyek" : "Semua proyek"}</option>
      {projects.data.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
    </select>
  </Field>;
}

export function ClusterFilter({ projectId, value, onChange, required = false }: {
  projectId: string; value: string; onChange: (id: string) => void; required?: boolean;
}) {
  const clusters = useList<Cluster>(projectId ? "/clusters" : null, { projectId, limit: 100, sortBy: "clusterName" });
  return <Field label="Cluster / blok" help={clusters.error ?? (clusters.loading ? "Memuat cluster…" : undefined)}>
    <select value={value} onChange={(event) => onChange(event.target.value)} disabled={!projectId || clusters.loading} required={required}>
      <option value="">{required ? "Pilih cluster / blok" : "Semua cluster / blok"}</option>
      {clusters.data.map((cluster) => <option key={cluster.id} value={cluster.id}>{cluster.clusterName} · Blok {cluster.blockName}</option>)}
    </select>
  </Field>;
}

export function UnitFilter({ projectId, value, onChange, required = false }: {
  projectId: string; value: string; onChange: (id: string) => void; required?: boolean;
}) {
  const [query, setQuery] = useState("");
  const search = useDebounce(query.trim());
  const units = useList<Unit>(projectId ? "/units" : null, { projectId, limit: 100, sortBy: "code", search: search || undefined });
  return <>
    <Field label="Cari unit"><input type="search" placeholder="Contoh A-01" value={query} onChange={(event) => setQuery(event.target.value)} disabled={!projectId} /></Field>
    <Field label="Unit" help={units.error ?? (units.loading ? "Memuat unit…" : undefined)}>
      <select value={value} onChange={(event) => onChange(event.target.value)} disabled={!projectId || units.loading} required={required}>
        <option value="">{required ? "Pilih unit" : "Seluruh proyek"}</option>
        {value && !units.data.some((unit) => unit.id === value) && <option value={value}>Unit terpilih</option>}
        {units.data.map((unit) => <option key={unit.id} value={unit.id}>{unit.code} · {unit.clusterName}</option>)}
      </select>
    </Field>
  </>;
}

export function ProjectsPage() {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebounce(query.trim());
  const projects = useList<Project>("/projects", { search, page, limit: 9, sortBy: "name" });

  return <div className="stack">
    <PageHeading title="Proyek" description="Buka proyek, cluster, dan unit untuk meninjau progres pembangunan." />
    <Panel><div className="filter-bar"><Field label="Cari proyek"><input type="search" placeholder="Contoh Midland Park" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></Field></div></Panel>
    <ListState loading={projects.loading} error={projects.error} empty={!projects.data.length} onRetry={projects.reload}>
      <div className="project-list">{projects.data.map((project) => <ProjectCard key={project.id} project={project} />)}</div>
      <Pagination page={projects.pagination?.page ?? page} totalPages={projects.pagination?.totalPages ?? 1} onChange={setPage} />
    </ListState>
  </div>;
}

function ProjectCard({ project }: { project: Project }) {
  const [showClusters, setShowClusters] = useState(false);
  const [page, setPage] = useState(1);
  const projectRoute = `/units?projectId=${encodeURIComponent(project.id)}`;
  const clusters = useList<Cluster>(showClusters ? "/clusters" : null, { projectId: project.id, page, limit: 8, sortBy: "clusterName" });

  return <Panel className="project-card">
    <div className="project-card-hero">
      {project.imageUrl ? <EvidenceImage src={project.imageUrl} alt={`Konstruksi ${project.name}`} /> : <Building2 size={36} aria-hidden />}
    </div>
    <div className="project-card-body">
      <p className="muted project-code">{project.code}{project.timezone && ` · ${timezoneLabel(project.timezone)}`}</p>
      <h2><Link href={projectRoute}>{project.name}</Link></h2>
      <p className="muted project-location"><MapPin size={15} aria-hidden />{project.address}</p>
      <div className="operation-actions project-card-actions">
        <Link href={projectRoute} className="button button-primary">Lihat unit <ArrowUpRight size={15} /></Link>
        <button className="button button-ghost" type="button" aria-expanded={showClusters} onClick={() => setShowClusters((value) => !value)}>Cluster / blok</button>
      </div>
      {showClusters && <ListState loading={clusters.loading} error={clusters.error} empty={!clusters.data.length} onRetry={clusters.reload}>
        <ul className="project-clusters">{clusters.data.map((cluster) => <li key={cluster.id}>
          <Link href={`${projectRoute}&clusterId=${encodeURIComponent(cluster.id)}`}>{cluster.clusterName} · Blok {cluster.blockName} <ChevronRight size={15} /></Link>
        </li>)}</ul>
        <Pagination page={clusters.pagination?.page ?? page} totalPages={clusters.pagination?.totalPages ?? 1} onChange={setPage} />
      </ListState>}
    </div>
  </Panel>;
}

export function UnitsPage({ delays = false, report = false }: { delays?: boolean; report?: boolean }) {
  const search = useSearchParams();
  return <UnitsList key={search.toString()} initialProject={search.get("projectId") ?? ""}
    initialCluster={search.get("clusterId") ?? ""} delays={delays} report={report} />;
}

function UnitsList({ initialProject, initialCluster, delays, report }: {
  initialProject: string; initialCluster: string; delays: boolean; report: boolean;
}) {
  const [projectId, setProjectId] = useState(initialProject);
  const [clusterId, setClusterId] = useState(initialCluster);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [contractor, setContractor] = useState("");
  const [supervisor, setSupervisor] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState(delays ? "delayDays:desc" : "code:asc");
  const [page, setPage] = useState(1);
  const [downloading, setDownloading] = useState(false);
  const search = useDebounce(query.trim());
  const contractorName = useDebounce(contractor.trim());
  const supervisorName = useDebounce(supervisor.trim());
  const [sortBy, sortOrder] = sort.split(":");
  const filters = { projectId: projectId || undefined, clusterId: clusterId || undefined, search: search || undefined,
    scheduleStatus: delays ? "delayed" : status || undefined, contractorName: contractorName || undefined,
    supervisorName: supervisorName || undefined, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined, sortBy, sortOrder };
  const units = useList<Unit>("/units", { ...filters, page, limit: 12 });

  function resetFilters() {
    setProjectId(""); setClusterId(""); setQuery(""); setStatus(""); setContractor("");
    setSupervisor(""); setDateFrom(""); setDateTo(""); setPage(1);
  }

  async function exportFile(format: "excel" | "pdf") {
    setDownloading(true);
    try { await downloadReport(format, filters); } finally { setDownloading(false); }
  }

  return <div className="stack">
    <PageHeading title={report ? "Laporan Progres" : delays ? "Unit Terlambat" : "Unit Proyek"}
      description={report ? "Unduh rekap seluruh unit yang cocok dengan filter." : delays ? "Pantau unit yang tertinggal dari jadwal baseline." : "Bandingkan progres aktual dan rencana setiap unit."}
      actions={report && <><button type="button" className="button button-ghost" onClick={() => exportFile("excel")} disabled={downloading}><ArrowDownToLine size={16} /> Unduh Excel</button>
        <button type="button" className="button button-primary" onClick={() => exportFile("pdf")} disabled={downloading}><ArrowDownToLine size={16} /> Unduh PDF</button></>} />
    {initialProject && !delays && !report && <Link className="operation-back" href="/projects"><ArrowLeft size={16} /> Kembali ke proyek</Link>}
    <Panel>
      <div className="filter-bar">
        <Field label="Cari unit"><input type="search" placeholder="Contoh A-01" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} /></Field>
        <ProjectFilter value={projectId} onChange={(value) => { setProjectId(value); setClusterId(""); setPage(1); }} />
        <ClusterFilter projectId={projectId} value={clusterId} onChange={(value) => { setClusterId(value); setPage(1); }} />
        {!delays && <Field label="Status"><select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Semua status</option><option value="not_started">Belum mulai</option><option value="on_track">Berjalan</option>
          <option value="delayed">Terlambat</option><option value="completed">Selesai</option>
        </select></Field>}
        <Field label="Urutkan"><select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>
          <option value="code:asc">Kode unit (A–Z)</option><option value="overallProgress:desc">Progres tertinggi</option>
          <option value="delayDays:desc">Keterlambatan terlama</option><option value="estimatedHandover:asc">Serah terima terdekat</option>
        </select></Field>
      </div>
      {delays && <div className="filter-bar operation-second-filter">
        <Field label="Kontraktor"><input type="search" placeholder="Contoh Adhi Konstruksi" value={contractor} onChange={(e) => { setContractor(e.target.value); setPage(1); }} /></Field>
        <Field label="Pengawas lapangan"><input type="search" placeholder="Contoh Raka Firmansyah" value={supervisor} onChange={(e) => { setSupervisor(e.target.value); setPage(1); }} /></Field>
        <DatePicker label="Serah terima dari" max={dateTo || undefined} value={dateFrom} onChange={(value) => { setDateFrom(value); setPage(1); }} />
        <DatePicker label="Serah terima hingga" min={dateFrom || undefined} value={dateTo} onChange={(value) => { setDateTo(value); setPage(1); }} />
      </div>}
      {(projectId || query || status || contractor || supervisor || dateFrom || dateTo) && <button type="button" className="button button-ghost operation-clear" onClick={resetFilters}><FilterX size={16} /> Bersihkan filter</button>}
    </Panel>
    <Panel title={report ? "Pratinjau rekap" : "Daftar unit"} actions={!units.loading && !units.error && <span className="muted">{fmtNumber(units.pagination?.total ?? units.data.length)} unit</span>}>
      <ListState loading={units.loading} error={units.error} empty={!units.data.length} onRetry={units.reload}>
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Unit</th><th>Proyek / cluster</th><th>Progres aktual</th><th>Rencana</th><th>Status</th>{delays && <><th>Kontraktor</th><th>Pengawas</th></>}<th>Target serah terima</th></tr></thead>
          <tbody>{units.data.map((unit) => <tr key={unit.id}>
            <th scope="row"><Link className="operation-table-link" href={`/units/${encodeURIComponent(unit.id)}`}>{unit.code} <ArrowUpRight size={14} /></Link></th>
            <td>{unit.projectName ?? "—"}<small>{[unit.clusterName, unit.blockName && `Blok ${unit.blockName}`].filter(Boolean).join(" · ")}</small></td>
            <td><div className="operation-progress"><strong>{fmtNumber(unit.overallProgress, 1)}%</strong><ProgressBar value={unit.overallProgress} /></div></td>
            <td>{fmtNumber(unit.plannedProgress, 1)}%</td>
            <td><StatusBadge status={unit.scheduleStatus} />{unit.delayDays > 0 && <small>{fmtNumber(unit.delayDays)} hari</small>}</td>
            {delays && <><td>{unit.contractorName || "—"}</td><td>{unit.supervisorName || "—"}</td></>}
            <td>{fmtDate(unit.estimatedHandover, unit.timezone)}</td>
          </tr>)}</tbody>
        </table></div>
        <Pagination page={units.pagination?.page ?? page} totalPages={units.pagination?.totalPages ?? 1} onChange={setPage} />
      </ListState>
    </Panel>
  </div>;
}

export function EvidenceImage({ src, alt }: { src: string; alt: string }) {
  if (!safeEvidenceUrl(src)) return null;
  // Signed and externally hosted evidence is served directly so the original remains accessible.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" />;
}

export function safeEvidenceUrl(src: string) {
  return /^(https?:\/\/[^\s]+|\/(?!\/)[^\s]*)$/i.test(src) && !src.includes("\\");
}

export function OpenMap({ coordinate, embed = false }: { coordinate?: Coordinate; embed?: boolean }) {
  if (!coordinate || !Number.isFinite(coordinate.latitude) || !Number.isFinite(coordinate.longitude)) return null;
  const { latitude, longitude, addressLabel } = coordinate;
  const marker = new URLSearchParams({ mlat: String(latitude), mlon: String(longitude) });
  const markerUrl = `https://www.openstreetmap.org/?${marker.toString()}#map=18/${latitude}/${longitude}`;
  const embedParams = new URLSearchParams({ bbox: `${longitude - 0.004},${latitude - 0.003},${longitude + 0.004},${latitude + 0.003}`, marker: `${latitude},${longitude}`, layer: "mapnik" });
  return <div className="operation-map">
    {embed && <iframe loading="lazy" title="Pin lokasi di OpenStreetMap" src={`https://www.openstreetmap.org/export/embed.html?${embedParams.toString()}`} />}
    <a className="operation-table-link" href={markerUrl} target="_blank" rel="noopener noreferrer">
      <MapPin size={16} /> {addressLabel || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`} <ArrowUpRight size={14} />
    </a>
  </div>;
}

export function MediaGallery({ items, timezone }: { items: Media[]; timezone?: ProjectTimezone }) {
  return <div className="operation-gallery">{items.map((item) => <article key={item.id}>
    <div className="operation-gallery-image">{safeEvidenceUrl(item.imageUrl) && (item.mediaType === "video"
      ? <video controls preload="metadata" src={item.imageUrl} aria-label={item.caption} />
      : <a target="_blank" rel="noopener noreferrer" href={item.imageUrl} aria-label={`Buka foto ${item.caption}`}><EvidenceImage src={item.imageUrl} alt={item.caption} /></a>)}</div>
    <div className="operation-gallery-card">
      <h3>{item.caption || item.milestoneName || "Dokumentasi lapangan"}</h3>
      <p className="muted">{fmtDate(item.takenAt, timezone, true)}{item.takenBy && ` · ${item.takenBy}`}</p>
      <StatusBadge status={item.approvalStatus} />
      <OpenMap coordinate={item.coordinate} />
    </div>
  </article>)}</div>;
}

function AuditDetails({ item }: { item: AuditLog }) {
  if (item.entityName !== "progress_update" || !item.after || typeof item.after !== "object") return <>—</>;
  const after = item.after as Record<string, unknown>;
  const before = item.before as Record<string, unknown> | null | undefined;
  return <>
    {typeof after.milestoneName === "string" && <strong>{after.milestoneName}</strong>}
    {typeof before?.progressPercent === "number" && typeof after.proposedProgress === "number" && <small>
      {item.action === "revision" ? "Usulan " : "Progres "}{fmtNumber(before.progressPercent, 1)}% → {fmtNumber(after.proposedProgress, 1)}%
    </small>}
    {typeof after.comment === "string" && <small className="operation-notes">{after.comment}</small>}
  </>;
}

export function UnitDetailPage({ id, profile }: { id: string; profile?: Profile }) {
  const [tab, setTab] = useState("milestones");
  const [page, setPage] = useState(1);
  const { data: unit, loading, error, reload } = useData<Unit>(`/units/${encodeURIComponent(id)}`);
  const canInspect = profile && ["admin", "pm", "owner"].includes(profile.role);
  const reviewAccess = profile && ["admin", "pm"].includes(profile.role);
  const gallery = useList<Media>(unit && tab === "gallery" ? "/media" : null,
    { unitId: id, approvalStatus: reviewAccess ? undefined : "approved", sortBy: "takenAt", sortOrder: "desc", page, limit: 12 });
  const history = useList<AuditLog>(unit && tab === "history" && canInspect ? `/units/${encodeURIComponent(id)}/history` : null,
    { sortBy: "createdAt", sortOrder: "desc", page, limit: 12 });

  return <div className="stack">
    <nav className="operation-breadcrumbs" aria-label="Lokasi halaman">
      <Link href="/projects">Proyek</Link><ChevronRight size={14} />
      {unit ? <><Link href={`/units?projectId=${encodeURIComponent(unit.projectId)}`}>{unit.projectName || "Unit proyek"}</Link>
        <ChevronRight size={14} /><Link href={`/units?projectId=${encodeURIComponent(unit.projectId)}&clusterId=${encodeURIComponent(unit.clusterId)}`}>{unit.clusterName || "Cluster"} {unit.blockName && `· Blok ${unit.blockName}`}</Link>
        <ChevronRight size={14} /><span aria-current="page">{unit.code}</span></> : <span>Unit</span>}
    </nav>
    <ListState loading={loading} error={error} empty={!unit} onRetry={reload}>
      {unit && <>
        <PageHeading title={`Unit ${unit.code}`} description={[unit.projectName, unit.clusterName, unit.blockName && `Blok ${unit.blockName}`, unit.unitType].filter(Boolean).join(" · ")} actions={<StatusBadge status={unit.scheduleStatus} />} />
        <div className="grid-two">
          <Panel title="Progres pembangunan">
            <div className="operation-unit-overview"><strong>{fmtNumber(unit.overallProgress, 1)}%</strong><span className="muted">Rencana {fmtNumber(unit.plannedProgress, 1)}%</span></div>
            <ProgressBar value={unit.overallProgress} />
            <dl className="operation-facts"><div><dt>Tahap saat ini</dt><dd>{unit.currentStageName || "—"}</dd></div><div><dt>Terakhir diperbarui</dt><dd>{fmtDate(unit.lastUpdatedAt, unit.timezone, true)}</dd></div>
              <div><dt>Target serah terima</dt><dd>{fmtDate(unit.estimatedHandover, unit.timezone)}</dd></div><div><dt>Deviasi jadwal</dt><dd>{unit.delayDays ? `${fmtNumber(unit.delayDays)} hari terlambat` : "—"}</dd></div></dl>
          </Panel>
          <Panel title="Informasi unit">
            <dl className="operation-facts"><div><dt>Kontraktor</dt><dd>{unit.contractorName || "—"}</dd></div><div><dt>Pengawas lapangan</dt><dd>{unit.supervisorName || "—"}</dd></div>
            <div><dt>Luas tanah</dt><dd>{unit.landAreaM2 ? `${fmtNumber(unit.landAreaM2)} m²` : "—"}</dd></div><div><dt>Luas bangunan</dt><dd>{unit.buildingAreaM2 ? `${fmtNumber(unit.buildingAreaM2)} m²` : "—"}</dd></div></dl>
            <OpenMap coordinate={unit.coordinate} />
          </Panel>
        </div>
        <nav className="operation-actions" aria-label="Bagian detail unit">{[
          ["milestones", "Milestone"], ["gallery", "Galeri foto"], ...(canInspect ? [["history", "Riwayat audit"]] : []),
        ].map(([key, label]) => <button key={key} className={`button ${key === tab ? "button-primary" : "button-ghost"}`} type="button"
          aria-pressed={key === tab} onClick={() => { setTab(key); setPage(1); }}>{label}</button>)}</nav>
        {tab === "milestones" && <Panel title="Milestone konstruksi">
          <ListState loading={false} empty={!unit.milestones?.length}>
            <div className="operation-milestones">{unit.milestones?.map((milestone) => <details key={milestone.id}>
              <summary><div className="operation-stage-title"><strong>{milestone.order}. {milestone.name}</strong><small className="muted">Bobot {fmtNumber(milestone.weightPercent, 1)}% · {fmtDate(milestone.plannedStart, unit.timezone)} – {fmtDate(milestone.plannedEnd, unit.timezone)}</small></div>
                <div className="operation-progress"><strong>{fmtNumber(milestone.progressPercent, 1)}%</strong><ProgressBar value={milestone.progressPercent} /></div><StatusBadge status={milestone.status} />
              </summary>
              <div className="operation-stage-detail">
                {milestone.actualEnd && <p>Selesai aktual {fmtDate(milestone.actualEnd, unit.timezone)}</p>}
                {milestone.notes && <p>{milestone.notes}</p>}
                {milestone.pmComment && reviewAccess && <p>{milestone.pmComment}</p>}
                {milestone.subItems?.length > 0 && <ul>{milestone.subItems.map((item) => <li key={item.id}><span aria-label={item.completed ? "Selesai" : "Belum selesai"}>{item.completed ? "✓" : "○"}</span> {item.title}</li>)}</ul>}
              </div>
            </details>)}</div>
          </ListState>
        </Panel>}
        {tab === "gallery" && <Panel title="Dokumentasi bergeotag"><ListState loading={gallery.loading} error={gallery.error} empty={!gallery.data.length} onRetry={gallery.reload}>
          <MediaGallery items={gallery.data} timezone={unit.timezone} />
          <Pagination page={gallery.pagination?.page ?? page} totalPages={gallery.pagination?.totalPages ?? 1} onChange={setPage} />
        </ListState></Panel>}
        {tab === "history" && canInspect && <Panel title="Riwayat perubahan"><ListState loading={history.loading} error={history.error} empty={!history.data.length} onRetry={history.reload}>
          <div className="table-wrap"><table className="data-table"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Entitas</th><th>Rincian</th></tr></thead>
            <tbody>{history.data.map((item) => <tr key={item.id}><td>{fmtDate(item.createdAt, unit.timezone, true)}</td><td>{item.actorName}</td>
              <td>{({ approved: "Menyetujui progres", revision: "Meminta revisi", update: "Memperbarui", create: "Membuat" } as Record<string, string>)[item.action] ?? item.action}</td>
              <td>{item.entityName === "progress_update" ? "Pembaruan progres" : item.entityName.replaceAll("_", " ")}</td><td><AuditDetails item={item} /></td></tr>)}</tbody>
          </table></div>
          <Pagination page={history.pagination?.page ?? page} totalPages={history.pagination?.totalPages ?? 1} onChange={setPage} />
        </ListState></Panel>}
      </>}
    </ListState>
  </div>;
}
