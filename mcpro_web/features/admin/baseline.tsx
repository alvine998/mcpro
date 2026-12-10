"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { DatePicker, Field, ListState, PageHeading, Pagination, Panel, StatusBadge } from "@/components/ui";
import { mutate, useList } from "@/lib/apiClient";
import { fmtDate, fmtNumber } from "@/lib/format";
import type { Cluster, Project, Unit } from "@/lib/models";
import { AdminDialog } from "./admin-dialog";
import { defaultMilestones } from "./model";
import { UnitListFilter, useAdminUnits } from "./unit-list-filter";

function BaselineDialog({ unit, initialProject, initialCluster, projects, onClose, onSaved }: {
  unit?: Unit; initialProject: string; initialCluster: string; projects: Project[];
  onClose: () => void; onSaved: () => void;
}) {
  const [projectId, setProjectId] = useState(unit?.projectId ?? initialProject);
  const [clusterId, setClusterId] = useState(initialCluster);
  const [order, setOrder] = useState(unit?.milestones[0]?.order ?? 1);
  const [start, setStart] = useState(unit?.milestones[0]?.plannedStart?.slice(0, 10) ?? "");
  const [end, setEnd] = useState(unit?.milestones[0]?.plannedEnd?.slice(0, 10) ?? "");
  const [busy, setBusy] = useState(false);
  const clusters = useList<Cluster>(!unit && projectId ? "/clusters" : null, { projectId, limit: 100 });
  const stages = unit?.milestones ?? defaultMilestones.map((stage, index) => ({ ...stage, order: index + 1 }));

  function chooseStage(value: number) {
    setOrder(value);
    const stage = unit?.milestones.find((item) => item.order === value);
    setStart(stage?.plannedStart?.slice(0, 10) ?? "");
    setEnd(stage?.plannedEnd?.slice(0, 10) ?? "");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await mutate("post", "/baseline-schedules", {
        ...(unit ? { unitId: unit.id } : { clusterId }),
        milestoneOrder: order, plannedStart: start, plannedEnd: end,
      });
      onSaved();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminDialog title={unit ? `Baseline Unit ${unit.code}` : "Baseline Cluster / Blok"} onClose={onClose} busy={busy}>
      <form className="stack" onSubmit={(event) => { void submit(event).catch(() => undefined); }}>
        {unit && <p className="muted">{unit.projectName} · {unit.clusterName} / {unit.blockName}</p>}
        {!unit && <div className="form-grid">
          <Field label="Proyek">
            <select required value={projectId} onChange={(event) => { setProjectId(event.target.value); setClusterId(""); }}>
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
        {clusters.error && <p className="admin-form-error" role="alert">{clusters.error}</p>}
        <Field label="Tahap milestone" help={unit ? undefined : "Tanggal diterapkan pada urutan tahap yang dipilih di setiap unit dalam blok."}>
          <select required value={order} onChange={(event) => chooseStage(Number(event.target.value))}>
            {stages.map((stage) => <option value={stage.order} key={stage.order}>{stage.order}. {stage.name}</option>)}
          </select>
        </Field>
        <div className="form-grid">
          <DatePicker label="Tanggal mulai" value={start} onChange={setStart} max={end || undefined} required />
          <DatePicker label="Target selesai" value={end} onChange={setEnd} min={start || undefined} required />
        </div>
        <div className="admin-actions admin-actions-end">
          <button type="button" className="button button-ghost" disabled={busy} onClick={onClose}>Batal</button>
          <button type="submit" className="button button-primary" disabled={busy || (!unit && !clusterId) || !stages.length}>{busy ? "Menyimpan…" : "Simpan baseline"}</button>
        </div>
      </form>
    </AdminDialog>
  );
}

export function BaselinePage() {
  const filter = useAdminUnits();
  const [editor, setEditor] = useState<{ unit?: Unit } | null>(null);
  const { units, page, setPage } = filter;
  return (
    <div className="stack">
      <PageHeading title="Rencana Jadwal" description="Tetapkan baseline milestone untuk satu unit atau seluruh unit dalam blok."
        actions={<button type="button" className="button button-primary" onClick={() => setEditor({})}>Atur baseline blok</button>} />
      <Panel>
        <UnitListFilter filter={filter} />
        <ListState loading={units.loading} error={units.error} empty={!units.data.length} onRetry={units.reload}>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Unit</th><th>Proyek</th><th>Cluster / blok</th><th>Tahap terjadwal</th><th>Rencana</th><th>Serah terima</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>{units.data.map((unit) => (
                <tr key={unit.id}>
                  <td><Link href={`/units/${encodeURIComponent(unit.id)}`}>{unit.code}</Link></td>
                  <td>{unit.projectName}</td><td>{unit.clusterName} / {unit.blockName}</td>
                  <td>{fmtNumber(unit.milestones.filter((stage) => stage.plannedStart && stage.plannedEnd).length)} / {fmtNumber(unit.milestones.length)}</td>
                  <td>{fmtNumber(unit.plannedProgress, 1)}%</td><td>{fmtDate(unit.estimatedHandover, unit.timezone)}</td>
                  <td><StatusBadge status={unit.scheduleStatus} /></td>
                  <td><button type="button" className="button button-ghost" onClick={() => setEditor({ unit })}>Atur</button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={units.pagination?.totalPages ?? 1} onChange={setPage} />
        </ListState>
      </Panel>
      {editor && <BaselineDialog unit={editor.unit} initialProject={filter.projectId} initialCluster={filter.clusterId} projects={filter.projects.data}
        onClose={() => setEditor(null)} onSaved={units.reload} />}
    </div>
  );
}
