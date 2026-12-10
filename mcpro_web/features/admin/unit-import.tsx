"use client";

import { useState, type FormEvent } from "react";
import { Field } from "@/components/ui";
import { mutate } from "@/lib/apiClient";
import { fmtDate, fmtNumber } from "@/lib/format";
import { AdminDialog } from "./admin-dialog";
import { importColumns, type ImportPreview } from "./model";

export function UnitImport({ projects, initialProject, onClose, onImported }: {
  projects: { value: string; label: string }[];
  initialProject: string;
  onClose: () => void;
  onImported: () => void;
}) {
  const [projectId, setProjectId] = useState(initialProject);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [busy, setBusy] = useState(false);

  function downloadTemplate() {
    const content = `${importColumns.join(",")}\r\n`;
    const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "template-impor-unit.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  async function upload(mode: "preview" | "commit") {
    if (!file || !projectId) return;
    setBusy(true);
    const body = new FormData();
    body.set("projectId", projectId);
    body.set("mode", mode);
    body.set("file", file);
    try {
      const result = await mutate<ImportPreview>("post", "/units/import", body);
      setPreview(result);
      if (mode === "commit" && result.imported) {
        onImported();
        onClose();
      }
    } finally {
      setBusy(false);
    }
  }

  function submitPreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void upload("preview").catch(() => undefined);
  }

  return (
    <AdminDialog title="Impor Massal Unit" onClose={onClose} busy={busy}>
      <form onSubmit={submitPreview} className="stack">
        <Field label="Proyek">
          <select required disabled={busy} value={projectId} onChange={(event) => { setProjectId(event.target.value); setPreview(null); }}>
            <option value="">Pilih proyek</option>
            {projects.map((project) => <option key={project.value} value={project.value}>{project.label}</option>)}
          </select>
        </Field>
        <Field label="Berkas Excel atau CSV" help="Pilih berkas .xlsx atau .csv. Gunakan cluster, blok, dan tipe yang sudah terdaftar serta format tanggal YYYY-MM-DD.">
          <input type="file" accept=".xlsx,.csv" required disabled={busy} onChange={(event) => { setFile(event.target.files?.[0] ?? null); setPreview(null); }} />
        </Field>
        <div className="admin-actions">
          <button type="button" className="button" onClick={downloadTemplate}>Unduh template CSV</button>
          <button type="submit" className="button button-primary" disabled={busy || !file || !projectId}>{busy ? "Memeriksa…" : "Validasi Pratinjau"}</button>
        </div>
      </form>
      {preview && <div className="stack">
        <p className="admin-summary">{fmtNumber(preview.validCount)} dari {fmtNumber(preview.rows.length)} baris siap diimpor.</p>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Baris</th><th>Unit</th><th>Cluster / blok</th><th>Tipe</th><th>Serah terima</th><th>Validasi</th></tr></thead>
            <tbody>{preview.rows.map((row) => (
              <tr key={row.row}>
                <td>{fmtNumber(row.row)}</td><td>{row.code || "—"}</td><td>{row.clusterName} / {row.blockName}</td>
                <td>{row.unitType || "—"}</td><td>{fmtDate(row.estimatedHandover)}</td>
                <td className={row.errors.length ? "admin-form-error" : undefined}>{row.errors.length ? row.errors.join(" ") : "Valid"}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="admin-actions admin-actions-end">
          <button
            className="button button-primary"
            type="button"
            disabled={busy || !preview.validCount || preview.validCount !== preview.rows.length}
            onClick={() => { void upload("commit").catch(() => undefined); }}
          >
            {busy ? "Menyimpan…" : `Impor ${fmtNumber(preview.validCount)} Unit`}
          </button>
        </div>
      </div>}
    </AdminDialog>
  );
}
