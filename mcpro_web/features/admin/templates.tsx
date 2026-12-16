"use client";

import { useState, type FormEvent } from "react";
import { Field, ListState, PageHeading, Pagination, Panel } from "@/components/ui";
import { mutate, useList } from "@/lib/apiClient";
import { fmtNumber } from "@/lib/format";
import type { Project, UnitType } from "@/lib/models";
import { AdminDialog } from "./admin-dialog";
import { defaultMilestones, type Template } from "./model";

function TemplateDialog({ mode, current, initialProject, projects, onClose, onSaved }: {
  mode: "edit" | "duplicate";
  current: Template | null;
  initialProject: string;
  projects: Project[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [projectId, setProjectId] = useState(current?.projectId || initialProject);
  const [unitTypeId, setUnitTypeId] = useState(mode === "edit" ? current?.unitTypeId ?? "" : "");
  const [weights, setWeights] = useState((current?.items ?? defaultMilestones).map((item) => String(item.weightPercent)));
  const [busy, setBusy] = useState(false);
  const types = useList<UnitType>(projectId ? "/unit-types" : null, { projectId, limit: 100 });
  const stages = current?.items ?? defaultMilestones;
  const total = weights.reduce((sum, weight) => sum + Math.round(Number(weight) * 100), 0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const identity = { projectId, unitTypeId, name: String(form.get("name") ?? "").trim() };
      if (mode === "duplicate" && current) {
        await mutate("post", `/milestone-templates/${encodeURIComponent(current.id)}/duplicate`, identity);
      } else {
        const items = stages.map((_, index) => ({
          name: String(form.get(`stage-${index}`)).trim(),
          weightPercent: Number(weights[index]),
          checklist: String(form.get(`checklist-${index}`)).split("\n").map((title) => title.trim()).filter(Boolean),
        }));
        await mutate(current ? "put" : "post", `/milestone-templates${current ? `/${encodeURIComponent(current.id)}` : ""}`, { ...identity, items });
      }
      onSaved();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminDialog
      title={mode === "duplicate" ? "Duplikasi Template Progress" : current ? "Edit Template Progress" : "Tambah Template Progress"}
      onClose={onClose}
      busy={busy}
    >
      <form className="stack" onSubmit={(event) => { void submit(event).catch(() => undefined); }}>
        <div className="form-grid">
          <Field label="Proyek">
            <select required value={projectId} onChange={(event) => { setProjectId(event.target.value); setUnitTypeId(""); }}>
              <option value="">Pilih proyek</option>
              {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
          </Field>
          <Field label="Tipe unit">
            <select required value={unitTypeId} disabled={!projectId || types.loading} onChange={(event) => setUnitTypeId(event.target.value)}>
              <option value="">Pilih tipe unit</option>
              {types.data.filter((type) => mode === "edit" || type.id !== current?.unitTypeId).map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
            </select>
          </Field>
          {types.error && <p className="admin-form-error" role="alert">{types.error}</p>}
          <Field label="Nama template">
            <input name="name" placeholder="Contoh Template rumah tipe 60" required defaultValue={mode === "duplicate" && current ? `${current.name} (salinan)` : current?.name ?? ""} />
          </Field>
        </div>
        {mode === "edit" && <div>
          <p className={total === 10_000 ? "admin-summary" : "admin-form-error"} role="status">
            Total bobot {fmtNumber(total / 100, 2)}% dari 100%.
          </p>
          {stages.map((item, index) => (
            <fieldset key={index} className="admin-template-stage">
              <legend>Tahap {index + 1}</legend>
              <div className="form-grid">
                <Field label="Nama tahap"><input name={`stage-${index}`} placeholder="Contoh Pondasi & Sloof" required defaultValue={item.name} /></Field>
                <Field label="Bobot (%)">
                  <input required type="number" placeholder="Contoh 15" min="0.01" max="100" step="0.01" value={weights[index]} onChange={(event) => {
                    setWeights(weights.map((weight, position) => position === index ? event.target.value : weight));
                  }} />
                </Field>
                <div className="admin-wide">
                  <Field label="Checklist" help="Satu item per baris.">
                    <textarea placeholder="Contoh Pengecoran fondasi" rows={3} required name={`checklist-${index}`} defaultValue={item.checklist.join("\n")} />
                  </Field>
                </div>
              </div>
            </fieldset>
          ))}
        </div>}
        <div className="admin-actions admin-actions-end">
          <button className="button button-ghost" type="button" disabled={busy} onClick={onClose}>Batal</button>
          <button className="button button-primary" disabled={busy || !unitTypeId || (mode === "edit" && total !== 10_000)} type="submit">
            {busy ? "Menyimpan…" : mode === "duplicate" ? "Duplikasi" : "Simpan"}
          </button>
        </div>
      </form>
    </AdminDialog>
  );
}

export function TemplatesPage() {
  const [projectId, setProjectId] = useState("");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<{ mode: "edit" | "duplicate"; current: Template | null } | null>(null);
  const [deleting, setDeleting] = useState<Template | null>(null);
  const [busy, setBusy] = useState(false);
  const projects = useList<Project>("/projects", { limit: 100 });
  const unitTypes = useList<UnitType>("/unit-types", { projectId, limit: 100 });
  const records = useList<Template>("/milestone-templates", { projectId, page, limit: 15, sortBy: "name", sortOrder: "asc" });

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    try {
      await mutate("delete", `/milestone-templates/${encodeURIComponent(deleting.id)}`);
      if (records.data.length === 1 && page > 1) setPage(page - 1);
      else records.reload();
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <PageHeading title="Template Progress" description="Konfigurasi tahapan progres konstruksi dan checklist untuk setiap tipe unit."
        actions={<button type="button" className="button button-primary" onClick={() => setEditor({ mode: "edit", current: null })}>Tambah template</button>} />
      <Panel>
        <div className="filter-bar">
          <Field label="Proyek">
            <select value={projectId} onChange={(event) => { setProjectId(event.target.value); setPage(1); }}>
              <option value="">Semua proyek</option>
              {projects.data.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
          </Field>
        </div>
        <ListState loading={records.loading} error={records.error} empty={!records.data.length} onRetry={records.reload}>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Nama</th><th>Proyek</th><th>Tipe unit</th><th>Tahap</th><th>Bobot</th><th>Aksi</th></tr></thead>
              <tbody>{records.data.map((template) => (
                <tr key={template.id}>
                  <td>{template.name}</td>
                  <td>{projects.data.find((project) => project.id === template.projectId)?.name ?? template.projectId}</td>
                  <td>{unitTypes.data.find((type) => type.id === template.unitTypeId)?.name ?? template.unitTypeId}</td>
                  <td>{fmtNumber(template.items.length)}</td>
                  <td>{fmtNumber(template.items.reduce((sum, item) => sum + item.weightPercent, 0), 2)}%</td>
                  <td><div className="admin-actions">
                    <button type="button" className="button button-ghost" onClick={() => setEditor({ mode: "edit", current: template })}>Edit</button>
                    <button type="button" className="button" onClick={() => setEditor({ mode: "duplicate", current: template })}>Duplikasi</button>
                    <button type="button" className="button button-danger" onClick={() => setDeleting(template)}>Hapus</button>
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={records.pagination?.totalPages ?? 1} onChange={setPage} />
        </ListState>
      </Panel>
      {editor && <TemplateDialog {...editor} initialProject={projectId} projects={projects.data} onClose={() => setEditor(null)} onSaved={records.reload} />}
      {deleting && <AdminDialog title="Hapus template?" onClose={() => setDeleting(null)} busy={busy}>
        <p>Hapus <strong>{deleting.name}</strong> dari daftar template untuk unit baru?</p>
        <div className="admin-actions admin-actions-end">
          <button type="button" className="button button-ghost" onClick={() => setDeleting(null)} disabled={busy}>Batal</button>
          <button type="button" className="button button-danger" disabled={busy} onClick={() => { void remove().catch(() => undefined); }}>{busy ? "Menghapus…" : "Ya, hapus"}</button>
        </div>
      </AdminDialog>}
    </div>
  );
}
