"use client";

import { useState, type FormEvent } from "react";
import { DatePicker, Field, Panel } from "@/components/ui";
import { mutate, useData } from "@/lib/apiClient";
import type { Unit } from "@/lib/models";
import { ProjectFilter, safeEvidenceUrl, UnitFilter } from "./projects";
import type { Payment } from "./types";

export function PaymentEditor({ payment, projectId: initialProject, onSaved, onClose }: {
  payment?: Payment;
  projectId: string;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [saved, setSaved] = useState(payment);
  const [projectId, setProject] = useState(initialProject);
  const [unitId, setUnit] = useState(payment?.unitId ?? "");
  const [milestoneId, setMilestone] = useState(payment?.linkedMilestoneId ?? "");
  const [dueDate, setDueDate] = useState(payment?.dueDate ?? "");
  const [busy, setBusy] = useState(false);
  const unit = useData<Unit>(unitId ? `/units/${encodeURIComponent(unitId)}` : null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const result = await mutate<Payment>(saved ? "put" : "post", saved ? `/payments/${saved.id}` : "/payments", {
        unitId, terminNumber: Number(form.get("terminNumber")), label: String(form.get("label")).trim(),
        dueDate: form.get("dueDate"), amount: Number(form.get("amount")), status: form.get("status"),
        party: form.get("party"), linkedMilestoneId: milestoneId || null,
      });
      setSaved(result);
      onSaved();
    } catch { /* mutate displays the API error. */ }
    finally { setBusy(false); }
  }

  async function upload(event: FormEvent<HTMLFormElement>, kind: "invoice" | "receipt") {
    event.preventDefault();
    if (!saved) return;
    const form = event.currentTarget;
    setBusy(true);
    try {
      const { fileUrl } = await mutate<{ fileUrl: string }>("put", `/payments/${saved.id}/${kind}`, new FormData(form));
      setSaved({ ...saved, [kind === "invoice" ? "invoiceUrl" : "receiptUrl"]: fileUrl });
      form.reset();
      onSaved();
    } catch { /* mutate displays the API error. */ }
    finally { setBusy(false); }
  }

  return <Panel title={saved ? "Kelola termin" : "Tambah termin"}
    actions={<button type="button" className="button button-ghost" onClick={onClose}>Tutup</button>}>
    <form className="stack operation-form" onSubmit={save}>
      {!saved ? <div className="form-grid">
        <ProjectFilter required value={projectId} onChange={(id) => { setProject(id); setUnit(""); setMilestone(""); }} />
        <UnitFilter required key={projectId} projectId={projectId} value={unitId} onChange={(id) => { setUnit(id); setMilestone(""); }} />
      </div> : <p>Unit {saved.unitCode}</p>}
      <div className="form-grid">
        <Field label="Nama termin"><input required name="label" placeholder="Contoh Termin 1 - Uang muka" maxLength={160} defaultValue={saved?.label} /></Field>
        <Field label="Nomor termin"><input required name="terminNumber" type="number" placeholder="Contoh 1" min="1" max="100" defaultValue={saved?.terminNumber ?? 1} /></Field>
        <Field label="Nominal (Rp)"><input required name="amount" type="number" placeholder="Contoh 50000000" min="0" max="10000000000000" step="0.01" defaultValue={saved?.amount} /></Field>
        <div><DatePicker label="Jatuh tempo" value={dueDate} onChange={setDueDate} required /><input type="hidden" name="dueDate" value={dueDate} /></div>
        <Field label="Pihak"><select name="party" defaultValue={saved?.party ?? "buyer"}>
          <option value="buyer">Pembeli</option><option value="contractor">Kontraktor</option>
        </select></Field>
        <Field label="Status"><select name="status" defaultValue={saved?.status ?? "upcoming"}>
          <option value="upcoming">Terjadwal</option><option value="due_soon">Jatuh tempo</option><option value="paid">Lunas</option>
        </select></Field>
        <Field label="Milestone"><select value={milestoneId} onChange={(event) => setMilestone(event.target.value)} disabled={!unit.data}>
          <option value="">Tanpa milestone</option>
          {unit.data?.milestones.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}
        </select></Field>
      </div>
      <div><button type="submit" className="button button-primary" disabled={busy || !unitId}>Simpan termin</button></div>
    </form>
    {saved && <div className="stack">
      {(["invoice", "receipt"] as const).map((kind) => {
        const label = kind === "invoice" ? "Invoice tagihan" : "Bukti bayar";
        const link = (kind === "invoice" ? saved.invoiceUrl : saved.receiptUrl) ?? "";
        return <form key={kind} className="operation-actions" onSubmit={(event) => upload(event, kind)}>
          <Field label={label} help="Pilih berkas PDF."><input required name="file" type="file" accept="application/pdf,.pdf" /></Field>
          <button type="submit" className="button button-secondary" disabled={busy}>Unggah PDF</button>
          {safeEvidenceUrl(link) && <a className="button button-ghost" href={link} target="_blank" rel="noreferrer">Buka {label.toLowerCase()}</a>}
        </form>;
      })}
    </div>}
  </Panel>;
}
