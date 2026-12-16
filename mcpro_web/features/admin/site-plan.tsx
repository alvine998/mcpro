"use client";

import Image from "next/image";
import { Download, Eye, Upload, ZoomIn, ZoomOut } from "lucide-react";
import { useRef, useState } from "react";
import { Field, ListState, PageHeading, Pagination, Panel } from "@/components/ui";
import { mutate, notify, useList } from "@/lib/apiClient";
import type { Project } from "@/lib/models";
import type { ProjectDocument } from "@/features/operations/types";
import { AdminDialog } from "./admin-dialog";

// Keep project plans separate from unit drawings in the existing Denah category.
const prefix = "Site Plan - ";
const imageTypes = ["image/jpeg", "image/png", "image/webp"];

export function SitePlanPage() {
  const [projectPage, setProjectPage] = useState(1);
  const projects = useList<Project>("/projects", { page: projectPage, limit: 100 });
  const [projectId, setProjectId] = useState("");
  const [page, setPage] = useState(1);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const plans = useList<ProjectDocument>(projectId ? "/documents" : null, {
    projectId, category: "Denah", search: prefix.trim(), archived: false,
    page, limit: 6, sortBy: "uploadedAt", sortOrder: "desc",
  });

  const images = plans.data.filter(plan => !plan.unitId && plan.title.startsWith(prefix));

  function resetFiles() {
    setFiles([]);
    if (input.current) input.current.value = "";
  }

  function chooseProject(id: string) {
    resetFiles();
    setProjectId(id);
    setPage(1);
  }

  async function upload() {
    if (!projectId || !files.length || busy) return;
    setBusy(true);
    let saved = 0;
    try {
      for (const file of files) {
        const preview = new window.Image();
        preview.src = URL.createObjectURL(file);
        try {
          await preview.decode();
        } catch {
          notify(`Gambar ${file.name} tidak dapat dibaca. Pilih berkas lain.`, "error");
          return;
        } finally {
          URL.revokeObjectURL(preview.src);
        }
        const data = new FormData();
        data.set("projectId", projectId);
        data.set("category", "Denah");
        data.set("title", prefix + file.name.slice(0, 160 - prefix.length));
        data.set("file", file);
        await mutate("post", "/documents", data);
        saved++;
      }
    } catch {
      // mutate reports the failure. Retain only the unsaved files for retry.
    } finally {
      if (saved) {
        setPage(1);
        plans.reload();
        if (input.current) input.current.value = "";
        setFiles(files.slice(saved));
      }
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <PageHeading title="Site Plan" description="Pilih proyek untuk mengunggah dan melihat gambar site plan." />
      <Panel>
        <ListState loading={projects.loading} error={projects.error} onRetry={projects.reload}>
          <div className="stack">
            <Field label="Proyek">
              <select value={projectId} disabled={busy} onChange={event => chooseProject(event.target.value)}>
                <option value="">Pilih proyek</option>
                {projects.data.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
              </select>
            </Field>
            {!busy && <Pagination page={projectPage} totalPages={projects.pagination?.totalPages ?? 1}
              onChange={next => { chooseProject(""); setProjectPage(next); }} />}
            <Field label="Gambar site plan" help="Pilih satu atau beberapa gambar JPG, PNG, atau WebP. Maksimal 10 MB per gambar.">
              <input ref={input} type="file" multiple accept={imageTypes.join(",")} disabled={!projectId || busy}
                onChange={event => {
                  const selected = Array.from(event.target.files ?? []);
                  if (selected.some(file => !imageTypes.includes(file.type) || !file.size || file.size > 10 * 1024 * 1024)) {
                    resetFiles();
                    notify("Pilih gambar JPG, PNG, atau WebP yang valid, maksimal 10 MB per gambar.", "error");
                    return;
                  }
                  setFiles(selected);
                }} />
            </Field>
            {files.length > 0 && <p className="muted admin-plan-name">{files.map(file => file.name).join(", ")}</p>}
            <div className="admin-actions">
              <button className="button button-primary" type="button" disabled={!files.length || busy} onClick={upload}>
                <Upload size={17} /> {busy ? "Mengunggah…" : "Unggah gambar"}
              </button>
              {!!files.length && <button type="button" className="button" disabled={busy} onClick={resetFiles}>Batal</button>}
            </div>
          </div>
        </ListState>
      </Panel>
      {projectId && <ListState loading={plans.loading} error={plans.error} onRetry={plans.reload}>
        {!images.length && <p className="muted">Belum ada gambar site plan untuk proyek ini.</p>}
        <div className="admin-plan-grid">
          {images.map(plan => <PlanCard key={plan.id} plan={plan} />)}
        </div>
        <Pagination page={page} totalPages={plans.pagination?.totalPages ?? 1} onChange={setPage} />
      </ListState>}
    </div>
  );
}

function PlanCard({ plan }: { plan: ProjectDocument }) {
  const [view, setView] = useState<"fit" | "original" | null>(null);
  const url = `/api/v1/documents/${encodeURIComponent(plan.id)}/download`;
  const name = plan.title.slice(prefix.length);
  const show = () => setView("fit");
  const download = <a className="button" href={url} download={name}><Download size={16} /> Unduh</a>;

  return (
    <figure className="admin-plan">
      <button type="button" className="admin-plan-thumb" aria-label={`Lihat ${name}`} aria-haspopup="dialog" onClick={show}>
        <Image src={url} unoptimized alt="" width={480} height={300} />
      </button>
      <figcaption>
        <strong className="admin-plan-name" title={name}>{name}</strong>
        <div className="admin-actions">
          <button type="button" className="button button-primary" aria-haspopup="dialog" onClick={show}>
            <Eye size={16} /> Lihat
          </button>
          {download}
        </div>
      </figcaption>
      {view && <AdminDialog title={name} onClose={() => setView(null)}>
        <div className="admin-plan-viewer" data-size={view} tabIndex={0}>
          <Image src={url} unoptimized alt={plan.title} width={1600} height={1000} loading="eager" />
        </div>
        <div className="admin-actions">
          <button type="button" className="button" onClick={() => setView(view === "fit" ? "original" : "fit")}>
            {view === "fit" ? <><ZoomIn size={16} /> Ukuran asli</> : <><ZoomOut size={16} /> Sesuaikan layar</>}
          </button>
          {download}
        </div>
      </AdminDialog>}
    </figure>
  );
}
