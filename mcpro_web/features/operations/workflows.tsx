"use client";

import { ArrowUpRight, Check, CloudUpload, FileDown, Send, X } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Field, ListState, PageHeading, Pagination, Panel, ProgressBar, StatusBadge } from "@/components/ui";
import { mutate, useData, useDebounce, useList } from "@/lib/apiClient";
import { fmtDate, fmtMoney, fmtNumber } from "@/lib/format";
import type { Profile, Project, Unit } from "@/lib/models";
import { ClusterFilter, EvidenceImage, ProjectFilter, UnitFilter, safeEvidenceUrl } from "./projects";
import { PaymentEditor } from "./payment-editor";
import { documentCategories, ticketStatuses, visitStatuses } from "./types";
import type { Announcement, Payment, ProjectDocument, SiteVisit, Ticket, TicketStatus } from "./types";

const channelNames: Record<string, string> = { in_app: "Kotak masuk aplikasi", push: "Notifikasi push", whatsapp: "WhatsApp", email: "Email" };

export function AnnouncementsPage() {
  const channels = useData<string[]>("/announcements/channels");
  const [audience, setAudience] = useState<Announcement["audience"]>("all");
  const [projectId, setProject] = useState("");
  const [clusterId, setCluster] = useState("");
  const [unitId, setUnit] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const enabled = selected.filter((channel) => channels.data?.includes(channel));
    if (!enabled.length) { setError("Pilih setidaknya satu kanal pengiriman."); return; }
    setSending(true);
    try {
      await mutate("post", "/announcements", { audience, title: title.trim(), body: body.trim(), channels: enabled,
        projectId: audience !== "all" ? projectId : undefined,
        clusterId: audience === "cluster" ? clusterId : undefined,
        unitId: audience === "unit" ? unitId : undefined });
      setTitle(""); setBody(""); setSelected([]);
    } catch { /* API feedback is displayed by mutate. */ }
    finally { setSending(false); }
  }

  return <div className="stack">
    <PageHeading title="Pengumuman" description="Kirim kabar pembangunan kepada pembeli dalam cakupan akun Anda." />
    <Panel title="Buat pengumuman">
      <form className="stack operation-form" onSubmit={submit}>
        <div className="form-grid">
          <Field label="Penerima"><select value={audience} onChange={(e) => {
            setAudience(e.target.value as Announcement["audience"]); setProject(""); setCluster(""); setUnit("");
          }}><option value="all">Semua pembeli dalam cakupan</option><option value="project">Satu proyek</option>
            <option value="cluster">Satu cluster / blok</option><option value="unit">Satu unit</option></select></Field>
          {audience !== "all" && <ProjectFilter value={projectId} required onChange={(id) => { setProject(id); setCluster(""); setUnit(""); }} />}
          {audience === "cluster" && <ClusterFilter projectId={projectId} value={clusterId} onChange={setCluster} required />}
          {audience === "unit" && <UnitFilter key={projectId} projectId={projectId} value={unitId} onChange={setUnit} required />}
        </div>
        <Field label="Judul pengumuman"><input placeholder="Contoh Jadwal pekerjaan minggu ini" required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Isi pengumuman"><textarea placeholder="Tuliskan informasi yang akan dikirim ke pembeli" required rows={6} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        <fieldset className="operation-channels"><legend>Kanal pengiriman</legend>
          <ListState loading={channels.loading} error={channels.error} empty={!channels.data?.length} onRetry={channels.reload}>
            <div className="operation-actions">{channels.data?.map((channel) => <label className="operation-channel" key={channel}>
              <input type="checkbox" checked={selected.includes(channel)} onChange={(e) => {
                setSelected((values) => e.target.checked ? [...values, channel] : values.filter((value) => value !== channel));
                setError("");
              }} />{channelNames[channel] ?? channel}</label>)}</div>
          </ListState>
        </fieldset>
        {error && <p className="operation-validation" role="alert">{error}</p>}
        <div className="operation-actions"><button className="button button-primary" disabled={sending || channels.loading} type="submit"><Send size={16} />{sending ? "Mengirim…" : "Kirim pengumuman"}</button></div>
      </form>
    </Panel>
  </div>;
}

function today(timezone: string = "Asia/Jakarta") {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  return ["year", "month", "day"].map((name) => parts.find(({ type }) => type === name)?.value).join("-");
}

export function TicketsPage() {
  const [projectId, setProject] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string>();
  const search = useDebounce(query.trim());
  const tickets = useList<Ticket>("/tickets", { projectId, status, type, search, page, limit: 12, sortBy: "targetDate" });
  const current = tickets.data.find((ticket) => ticket.id === selected);

  return <div className="stack">
    <PageHeading title="Permintaan Bantuan" description="Tetapkan penanggung jawab dan tinjau tenggat penyelesaian setiap permintaan bantuan." />
    <Panel title="Daftar permintaan bantuan">
      <div className="filter-bar operation-toolbar">
        <Field label="Cari permintaan"><input type="search" placeholder="Contoh TKT-001 atau fasad" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} /></Field>
        <ProjectFilter value={projectId} onChange={(value) => { setProject(value); setPage(1); }} />
        <Field label="Jenis"><select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}><option value="">Semua jenis</option><option value="complaint">Keluhan pembeli</option><option value="defect">Temuan lapangan</option></select></Field>
        <Field label="Status"><select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">Semua status</option>
          {Object.entries(ticketStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
      </div>
      <ListState loading={tickets.loading} error={tickets.error} empty={!tickets.data.length} onRetry={tickets.reload}>
        <div className="table-wrap"><table className="data-table"><thead><tr><th>Permintaan</th><th>Unit</th><th>Status</th><th>Prioritas</th><th>Target / SLA</th><th>Penanggung jawab</th><th><span className="sr-only">Aksi</span></th></tr></thead>
          <tbody>{tickets.data.map((ticket) => <tr key={ticket.id}>
            <th scope="row">{ticket.title}<small>{ticket.ticketCode} · {ticket.type === "defect" ? "Temuan lapangan" : "Keluhan pembeli"}</small></th>
            <td><Link className="operation-table-link" href={`/units/${encodeURIComponent(ticket.unitId)}`}>{ticket.unitCode}</Link></td>
            <td><StatusBadge status={ticket.status} /></td><td><StatusBadge status={ticket.priority} /></td>
            <td>{fmtDate(ticket.targetDate)}{ticket.status !== "resolved" && ticket.targetDate && ticket.targetDate.slice(0, 10) < today() && <small className="operation-validation">Melewati SLA</small>}</td>
            <td>{ticket.assignedTo || "Belum ditugaskan"}</td>
            <td><button type="button" className="button button-ghost" aria-expanded={selected === ticket.id} onClick={() => setSelected((value) => value === ticket.id ? undefined : ticket.id)}>Kelola</button></td>
          </tr>)}</tbody></table></div>
        <Pagination page={tickets.pagination?.page ?? page} totalPages={tickets.pagination?.totalPages ?? 1} onChange={setPage} />
      </ListState>
    </Panel>
    {current && <TicketEditor key={current.id} ticket={current} afterSave={() => { tickets.reload(); setSelected(undefined); }} />}
  </div>;
}

function TicketEditor({ ticket, afterSave }: { ticket: Ticket; afterSave: () => void }) {
  const [assignedTo, setAssignedTo] = useState(ticket.assignedTo);
  const [status, setStatus] = useState(ticket.status);
  const [reply, setReply] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      await mutate("patch", `/tickets/${encodeURIComponent(ticket.id)}`, { assignedTo, status, reply });
      afterSave();
    } catch { /* API feedback is displayed by mutate. */ }
    finally { setSaving(false); }
  }

  return <Panel title={ticket.ticketCode}>
    <form className="stack operation-form" onSubmit={save}>
      <p className="operation-notes">{ticket.description}</p>
      {ticket.photoUrl && <div className="operation-ticket-photo"><EvidenceImage src={ticket.photoUrl} alt={`Bukti ${ticket.ticketCode}`} /></div>}
      {ticket.lastReply && <div><h3>Balasan terakhir</h3><p className="muted operation-notes">{ticket.lastReply}</p></div>}
      <div className="form-grid">
        <Field label="Penanggung jawab"><input placeholder="Contoh Raka Firmansyah" value={assignedTo} maxLength={120} onChange={(e) => setAssignedTo(e.target.value)} /></Field>
        <Field label="Ubah status"><select value={status} onChange={(e) => setStatus(e.target.value as TicketStatus)}>
          {Object.entries(ticketStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></Field>
      </div>
      <Field label="Tulis balasan"><textarea placeholder="Tuliskan tanggapan untuk permintaan ini" value={reply} maxLength={2500} rows={4} onChange={(e) => setReply(e.target.value)} /></Field>
      <div className="operation-actions"><button type="submit" disabled={saving} className="button button-primary">{saving ? "Menyimpan…" : "Simpan perubahan"}</button></div>
    </form>
  </Panel>;
}

export function VisitsPage() {
  const [projectId, setProject] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<string>();
  const visits = useList<SiteVisit>("/site-visits", { projectId, status, page, limit: 12, sortBy: "visitDate" });

  async function decide(id: string, next: "confirmed" | "cancelled") {
    setPending(id);
    try { await mutate("patch", `/site-visits/${encodeURIComponent(id)}`, { status: next }); visits.reload(); }
    catch { /* API feedback is displayed by mutate. */ }
    finally { setPending(undefined); }
  }

  return <div className="stack">
    <PageHeading title="Kunjungan Lokasi" description="Kelola permintaan kunjungan pembeli dan konfirmasi jadwal ke lokasi." />
    <Panel title="Permintaan kunjungan">
      <div className="filter-bar operation-toolbar">
        <ProjectFilter value={projectId} onChange={(value) => { setProject(value); setPage(1); }} />
        <Field label="Status"><select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">Semua status</option>
          {Object.entries(visitStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
      </div>
      <ListState loading={visits.loading} error={visits.error} empty={!visits.data.length} onRetry={visits.reload}>
        <div className="table-wrap"><table className="data-table"><thead><tr><th>Unit / pembeli</th><th>Jadwal</th><th>Pengunjung</th><th>Catatan</th><th>Status</th><th><span className="sr-only">Aksi</span></th></tr></thead>
          <tbody>{visits.data.map((visit) => <tr key={visit.id}>
            <th scope="row"><Link className="operation-table-link" href={`/units/${encodeURIComponent(visit.unitId)}`}>{visit.unitCode}</Link><small>{visit.buyerName}</small></th>
            <td>{fmtDate(visit.visitDate)}<small>{visit.timeSlot}</small></td><td>{fmtNumber(visit.visitorCount)} orang</td><td>{visit.notes || "—"}</td>
            <td>{visit.status === "cancelled" ? <span className="status-badge status-red">Dibatalkan</span> : <StatusBadge status={visit.status} />}</td>
            <td>{visit.status === "requested" && <div className="operation-actions">
              <button type="button" className="button button-primary" disabled={Boolean(pending)} onClick={() => decide(visit.id, "confirmed")}><Check size={15} /> Konfirmasi</button>
              <button type="button" className="button button-ghost" disabled={Boolean(pending)} onClick={() => decide(visit.id, "cancelled")}><X size={15} /> Batalkan</button>
            </div>}</td>
          </tr>)}</tbody></table></div>
        <Pagination page={visits.pagination?.page ?? page} totalPages={visits.pagination?.totalPages ?? 1} onChange={setPage} />
      </ListState>
    </Panel>
  </div>;
}

export function FinancePage({ live }: { live: boolean }) {
  const [projectId, setProject] = useState("");
  const [editing, setEditing] = useState<Payment | "new">();
  const [party, setParty] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebounce(query.trim());
  const payments = useList<Payment>("/payments", { projectId, search, party, page, limit: 12, sortBy: "dueDate" });

  return <div className="stack">
    <PageHeading title="Termin & Progres" description="Kelola termin pembeli dan pencairan kontraktor berdasarkan progres yang disetujui PM."
      actions={live && <button type="button" className="button button-primary" onClick={() => setEditing("new")}>Tambah termin</button>} />
    {editing && <PaymentEditor key={editing === "new" ? editing : editing.id}
      payment={editing === "new" ? undefined : editing} projectId={projectId}
      onClose={() => setEditing(undefined)} onSaved={() => payments.reload()} />}
    <Panel title="Jadwal termin">
      <div className="filter-bar operation-toolbar">
        <Field label="Cari termin atau unit"><input type="search" placeholder="Contoh pembayaran struktur atau A-01" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} /></Field>
        <ProjectFilter value={projectId} onChange={(value) => { setProject(value); setPage(1); }} />
        <Field label="Jenis termin"><select value={party} onChange={(e) => { setParty(e.target.value); setPage(1); }}><option value="">Semua jenis</option>
          <option value="buyer">Pembeli</option><option value="contractor">Kontraktor</option></select></Field>
      </div>
      <ListState loading={payments.loading} error={payments.error} empty={!payments.data.length} onRetry={payments.reload}>
        <div className="table-wrap"><table className="data-table"><thead><tr><th>Termin</th><th>Unit</th><th>Milestone / progres valid</th><th>Jatuh tempo</th><th>Nominal</th><th>Status</th>{live && <th>Aksi</th>}</tr></thead>
          <tbody>{payments.data.map((payment) => <tr key={payment.id}>
            <th scope="row">{payment.label}<small>{payment.party === "contractor" ? "Kontraktor" : "Pembeli"}</small></th>
            <td><Link className="operation-table-link" href={`/units/${encodeURIComponent(payment.unitId)}`}>{payment.unitCode || payment.unitId}</Link></td>
            <td>{payment.linkedMilestone}<div className="operation-progress"><strong>{fmtNumber(payment.validatedProgress ?? 0, 1)}%</strong><ProgressBar value={payment.validatedProgress ?? 0} /></div></td>
            <td>{fmtDate(payment.dueDate)}</td><td className="operation-nowrap">{fmtMoney(payment.amount)}</td><td><StatusBadge status={payment.status} /></td>
            {live && <td><button type="button" className="button button-ghost" onClick={() => setEditing(payment)}>Kelola</button></td>}
          </tr>)}</tbody></table></div>
        <Pagination page={payments.pagination?.page ?? page} totalPages={payments.pagination?.totalPages ?? 1} onChange={setPage} />
      </ListState>
    </Panel>
  </div>;
}

export function DocumentsPage({ profile }: { profile?: Profile }) {
  const [projectId, setProject] = useState("");
  const [unitId, setUnit] = useState("");
  const [category, setCategory] = useState("");
  const [archived, setArchived] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<string>();
  const [showUpload, setShowUpload] = useState(false);
  const search = useDebounce(query.trim());
  const canEdit = profile && ["admin", "pm"].includes(profile.role);
  const documents = useList<ProjectDocument>("/documents", { projectId, unitId, category, archived, search, page, limit: 12, sortBy: "uploadedAt", sortOrder: "desc" });
  const projects = useList<Project>("/projects", { limit: 100 });

  async function update(id: string, patch: Record<string, boolean>) {
    setPending(id);
    try { await mutate("patch", `/documents/${encodeURIComponent(id)}`, patch); documents.reload(); }
    catch { /* API feedback is displayed by mutate. */ }
    finally { setPending(undefined); }
  }

  return <div className="stack">
    <PageHeading title="Dokumen" description="Kelola berkas proyek dan unit menurut jenis dokumen serta status verifikasi."
      actions={canEdit && <button type="button" className="button button-primary" aria-expanded={showUpload} onClick={() => setShowUpload((value) => !value)}><CloudUpload size={17} /> Unggah dokumen</button>} />
    {showUpload && canEdit && <UploadDocument afterUpload={() => { setShowUpload(false); documents.reload(); }} />}
    <Panel title="Daftar dokumen">
      <div className="filter-bar operation-toolbar">
        <Field label="Cari dokumen"><input type="search" placeholder="Contoh PPJB atau denah" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} /></Field>
        <ProjectFilter value={projectId} onChange={(value) => { setProject(value); setUnit(""); setPage(1); }} />
        {projectId && <UnitFilter key={projectId} projectId={projectId} value={unitId} onChange={(value) => { setUnit(value); setPage(1); }} />}
        <Field label="Kategori"><select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}><option value="">Semua kategori</option>
          {documentCategories.map((value) => <option key={value} value={value}>{value}</option>)}</select></Field>
        <Field label="Tampilan"><select value={archived ? "archived" : "active"} onChange={(e) => { setArchived(e.target.value === "archived"); setPage(1); }}>
          <option value="active">Dokumen aktif</option><option value="archived">Arsip</option></select></Field>
      </div>
      <ListState loading={documents.loading} error={documents.error} empty={!documents.data.length} onRetry={documents.reload}>
        <div className="table-wrap"><table className="data-table"><thead><tr><th>Dokumen</th><th>Proyek / unit</th><th>Tanggal unggah</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>{documents.data.map((record) => <tr key={record.id}>
            <th scope="row">{record.title}<small>{record.category}</small></th>
            <td>{record.projectName}{record.unitId && <small><Link className="operation-table-link" href={`/units/${encodeURIComponent(record.unitId)}`}>{record.unitCode || record.unitId} <ArrowUpRight size={13} /></Link></small>}</td>
            <td>{fmtDate(record.uploadedAt, projects.data.find(({ id }) => id === record.projectId)?.timezone, true)}</td>
            <td>{record.archived ? <StatusBadge status="archived" /> : record.verified ? <StatusBadge status="verified" /> : <span className="status-badge status-gold">Perlu verifikasi</span>}</td>
            <td><div className="operation-actions">
              {safeEvidenceUrl(record.fileUrl) && <a href={record.fileUrl} target="_blank" rel="noopener noreferrer" className="button button-ghost"><FileDown size={16} /> Unduh</a>}
              {canEdit && <>
                {!record.verified && !record.archived && <button type="button" className="button button-primary" disabled={Boolean(pending)} onClick={() => update(record.id, { verified: true })}>Verifikasi</button>}
                <button type="button" className="button button-ghost" disabled={Boolean(pending)} onClick={() => update(record.id, { archived: !record.archived })}>{record.archived ? "Pulihkan" : "Arsipkan"}</button>
              </>}
            </div></td>
          </tr>)}</tbody></table></div>
        <Pagination page={documents.pagination?.page ?? page} totalPages={documents.pagination?.totalPages ?? 1} onChange={setPage} />
      </ListState>
    </Panel>
  </div>;
}

function UploadDocument({ afterUpload }: { afterUpload: () => void }) {
  const [projectId, setProject] = useState("");
  const [unitId, setUnit] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const unit = useData<Unit>(unitId ? `/units/${encodeURIComponent(unitId)}` : null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("projectId", projectId);
    if (unitId) data.set("unitId", unitId);
    const file = data.get("file");
    if (!projectId || (unitId && unit.data?.projectId !== projectId)) { setError("Pilih proyek dan unit yang sesuai."); return; }
    if (!(file instanceof File) || file.size === 0 || file.size > 10 * 1024 * 1024) { setError("Pilih berkas dengan ukuran maksimal 10 MB."); return; }
    setUploading(true);
    try { await mutate("post", "/documents", data); afterUpload(); }
    catch { /* API feedback is displayed by mutate. */ }
    finally { setUploading(false); }
  }

  return <Panel title="Unggah berkas">
    <form className="stack operation-form" onSubmit={submit}>
      <div className="form-grid">
        <ProjectFilter value={projectId} onChange={(value) => { setProject(value); setUnit(""); setError(""); }} required />
        {projectId && <UnitFilter key={projectId} projectId={projectId} value={unitId} onChange={(value) => { setUnit(value); setError(""); }} />}
        <Field label="Judul"><input name="title" placeholder="Contoh PPJB unit A-01" maxLength={160} required /></Field>
        <Field label="Kategori"><select name="category" defaultValue="" required><option value="">Pilih kategori</option>
          {documentCategories.map((value) => <option key={value} value={value}>{value}</option>)}</select></Field>
      </div>
      <Field label="Berkas dokumen" help="Pilih berkas PDF, JPG, atau PNG dengan ukuran maksimal 10 MB."><input type="file" name="file" accept="application/pdf,image/jpeg,image/png" onChange={() => setError("")} required /></Field>
      {error && <p className="operation-validation" role="alert">{error}</p>}
      <div className="operation-actions"><button type="submit" className="button button-primary" disabled={uploading || unit.loading}>
        <CloudUpload size={16} /> {uploading ? "Mengunggah…" : "Unggah"}</button></div>
    </form>
  </Panel>;
}
