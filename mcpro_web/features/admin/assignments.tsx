"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Field, ListState, PageHeading, Pagination, Panel } from "@/components/ui";
import { mutate, useDebounce, useList } from "@/lib/apiClient";
import { fmtNumber } from "@/lib/format";
import type { Cluster, Profile, Project, Unit } from "@/lib/models";
import { AdminDialog } from "./admin-dialog";
import { UnitListFilter, useAdminUnits } from "./unit-list-filter";

function AssignmentDialog({ unit, initialProject, initialCluster, projects, onClose, onSaved }: {
  unit?: Unit; initialProject: string; initialCluster: string; projects: Project[];
  onClose: () => void; onSaved: () => void;
}) {
  const [projectId, setProjectId] = useState(unit?.projectId ?? initialProject);
  const [clusterId, setClusterId] = useState(unit?.clusterId ?? initialCluster);
  const [supervisorId, setSupervisorId] = useState(unit?.supervisorId ?? "");
  const [buyerIds, setBuyerIds] = useState(unit?.buyerIds ?? []);
  const [buyerQuery, setBuyerQuery] = useState("");
  const [buyerPage, setBuyerPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const buyerSearch = useDebounce(buyerQuery.trim());
  const clusters = useList<Cluster>(!unit && projectId ? "/clusters" : null, { projectId, limit: 100 });
  const supervisors = useList<Profile>(projectId ? "/users" : null, { projectId, role: "field_supervisor", limit: 100 });
  const buyers = useList<Profile>(unit ? "/users" : null, { role: "buyer", search: buyerSearch, page: buyerPage, limit: 8 });
  const updatedBuyers = buyerIds.filter((id) => !unit?.buyerIds?.includes(id));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const assignments = { supervisorId, contractorName: String(form.get("contractorName") ?? "").trim() };
    setBusy(true);
    try {
      if (unit) {
        await mutate("post", `/units/${encodeURIComponent(unit.id)}/assign`, {
          ...assignments, buyerIds, inviteChannel: updatedBuyers.length ? form.get("inviteChannel") : "",
        });
      } else {
        await mutate("post", "/units/assignments", { ...assignments, clusterId });
      }
      onSaved();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminDialog title={unit ? `Penugasan Unit ${unit.code}` : "Penugasan Cluster / Blok"} onClose={onClose} busy={busy}>
      <form className="stack" onSubmit={(event) => { void submit(event).catch(() => undefined); }}>
        {unit && <p className="muted">{unit.projectName} · {unit.clusterName} / {unit.blockName}</p>}
        {!unit && <div className="form-grid">
          <Field label="Proyek">
            <select required value={projectId} onChange={(event) => { setProjectId(event.target.value); setClusterId(""); setSupervisorId(""); }}>
              <option value="">Pilih proyek</option>
              {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
          </Field>
          <Field label="Cluster / blok">
            <select required value={clusterId} disabled={!projectId || clusters.loading} onChange={(event) => setClusterId(event.target.value)}>
              <option value="">Pilih cluster atau blok</option>
              {clusters.data.map((cluster) => <option key={cluster.id} value={cluster.id}>{cluster.clusterName} / {cluster.blockName}</option>)}
            </select>
          </Field>
        </div>}
        <div className="form-grid">
          <Field label="Pengawas lapangan">
            <select disabled={!projectId || supervisors.loading} value={supervisorId} onChange={(event) => setSupervisorId(event.target.value)}>
              <option value="">{unit ? "Tanpa pengawas" : "Pertahankan pengawas saat ini"}</option>
              {unit?.supervisorId && !supervisors.data.some((user) => user.id === unit.supervisorId)
                && <option value={unit.supervisorId}>{unit.supervisorName ?? unit.supervisorId}</option>}
              {supervisors.data.filter((profile) => profile.active !== false).map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
            </select>
          </Field>
          <Field label="Kontraktor" help={unit ? undefined : "Kosongkan untuk mempertahankan kontraktor saat ini."}>
            <input name="contractorName" placeholder="Contoh PT Adhi Konstruksi" maxLength={160} defaultValue={unit?.contractorName ?? ""} />
          </Field>
        </div>
        {(clusters.error || supervisors.error) && <p className="admin-form-error" role="alert">{clusters.error || supervisors.error}</p>}
        {unit && <fieldset>
          <legend>Buyer terhubung</legend>
          <p className="muted">Buyer saat ini: {unit.buyerName || "Belum ada"}. {fmtNumber(buyerIds.length)} dipilih untuk disimpan.</p>
          <Field label="Cari buyer">
            <input type="search" placeholder="Nama atau email pembeli" value={buyerQuery} onChange={(event) => { setBuyerQuery(event.target.value); setBuyerPage(1); }} />
          </Field>
          <ListState loading={buyers.loading} error={buyers.error} empty={!buyers.data.length} onRetry={buyers.reload}>
            <div className="admin-checks">{buyers.data.filter((profile) => profile.active !== false).map((profile) => (
              <label key={profile.id} className="admin-check">
                <input type="checkbox" checked={buyerIds.includes(profile.id)} onChange={(event) => setBuyerIds(event.target.checked
                  ? [...buyerIds, profile.id] : buyerIds.filter((id) => id !== profile.id))} />
                {profile.name}
              </label>
            ))}</div>
            <Pagination page={buyerPage} totalPages={buyers.pagination?.totalPages ?? 1} onChange={setBuyerPage} />
          </ListState>
        </fieldset>}
        {updatedBuyers.length > 0 && <Field label="Undangan buyer baru" help="Undangan diproses oleh layanan REST API saat penugasan disimpan.">
          <select name="inviteChannel" defaultValue="email">
            <option value="">Tanpa undangan</option><option value="email">Email</option><option value="whatsapp">WhatsApp</option>
          </select>
        </Field>}
        <div className="admin-actions admin-actions-end">
          <button type="button" className="button button-ghost" disabled={busy} onClick={onClose}>Batal</button>
          <button type="submit" className="button button-primary" disabled={busy || !clusterId}>{busy ? "Menyimpan…" : "Simpan penugasan"}</button>
        </div>
      </form>
    </AdminDialog>
  );
}

export function AssignmentsPage() {
  const filter = useAdminUnits();
  const [editor, setEditor] = useState<{ unit?: Unit } | null>(null);
  const { units, page, setPage } = filter;
  return (
    <div className="stack">
      <PageHeading title="Penugasan & Buyer" description="Tetapkan pengawas dan kontraktor, lalu hubungkan buyer dengan unitnya."
        actions={<button type="button" className="button button-primary" onClick={() => setEditor({})}>Tugaskan blok</button>} />
      <Panel>
        <UnitListFilter filter={filter} />
        <ListState loading={units.loading} error={units.error} empty={!units.data.length} onRetry={units.reload}>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Unit</th><th>Proyek</th><th>Cluster / blok</th><th>Pengawas</th><th>Kontraktor</th><th>Buyer</th><th>Aksi</th></tr></thead>
              <tbody>{units.data.map((unit) => (
                <tr key={unit.id}>
                  <td><Link href={`/units/${encodeURIComponent(unit.id)}`}>{unit.code}</Link></td>
                  <td>{unit.projectName}</td><td>{unit.clusterName} / {unit.blockName}</td>
                  <td>{unit.supervisorName || "—"}</td><td>{unit.contractorName || "—"}</td><td>{unit.buyerName || "—"}</td>
                  <td><button type="button" className="button button-ghost" onClick={() => setEditor({ unit })}>Atur</button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={units.pagination?.totalPages ?? 1} onChange={setPage} />
        </ListState>
      </Panel>
      {editor && <AssignmentDialog unit={editor.unit} initialProject={filter.projectId} initialCluster={filter.clusterId} projects={filter.projects.data}
        onClose={() => setEditor(null)} onSaved={units.reload} />}
    </div>
  );
}
