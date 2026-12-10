"use client";

import { ArrowRight, Check, MessageSquare, MoveUpRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Field, ListState, PageHeading, Pagination, Panel, StatusBadge } from "@/components/ui";
import { mutate, useData, useDebounce, useList } from "@/lib/apiClient";
import { fmtDate, fmtNumber } from "@/lib/format";
import type { Approval, Media, Project, Unit } from "@/lib/models";
import { MediaGallery, OpenMap, ProjectFilter } from "./projects";
import type { Decision } from "./types";

export function ApprovalsPage() {
  const [projectId, setProjectId] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string>();
  const search = useDebounce(query.trim());
  const queue = useList<Approval>("/approvals/pending", { projectId, search, page, limit: 12, sortBy: "updateDate", sortOrder: "desc" });
  const projects = useList<Project>("/projects", { limit: 100, sortBy: "name" });
  const current = queue.data.find((row) => row.id === selected);

  return <div className="stack">
    <PageHeading title="Verifikasi Progres" description="Tinjau usulan tim lapangan dan bukti foto sebelum progres dipublikasikan." />
    <Panel title="Menunggu persetujuan" actions={!queue.loading && !queue.error && <span className="muted">{fmtNumber(queue.pagination?.total ?? queue.data.length)} usulan</span>}>
      <div className="filter-bar operation-toolbar">
        <Field label="Cari unit atau milestone"><input type="search" placeholder="Contoh A-01 atau Pondasi" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} /></Field>
        <ProjectFilter value={projectId} onChange={(value) => { setProjectId(value); setPage(1); }} />
      </div>
      <ListState loading={queue.loading} error={queue.error} empty={!queue.data.length} onRetry={queue.reload}>
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Unit / milestone</th><th>Proyek</th><th>Pengirim</th><th>Tanggal usulan</th><th>Perubahan</th><th><span className="sr-only">Aksi</span></th></tr></thead>
          <tbody>{queue.data.map((row) => <tr key={row.id}>
            <th scope="row">{row.unitCode}<small>{row.milestoneName}</small></th>
            <td>{projects.data.find((project) => project.id === row.projectId)?.name ?? "—"}</td>
            <td>{row.submittedBy}</td><td>{fmtDate(row.updateDate)}</td>
            <td><span className="operation-inline">{fmtNumber(row.previousProgress, 1)}% <ArrowRight size={14} aria-hidden /> <strong>{fmtNumber(row.progressPercent, 1)}%</strong></span></td>
            <td><button type="button" className={`button ${selected === row.id ? "button-primary" : "button-ghost"}`} aria-expanded={selected === row.id}
              onClick={() => setSelected((selection) => selection === row.id ? undefined : row.id)}>Tinjau {row.unitCode}</button></td>
          </tr>)}</tbody>
        </table></div>
        <Pagination page={queue.pagination?.page ?? page} totalPages={queue.pagination?.totalPages ?? 1} onChange={(value) => { setPage(value); setSelected(undefined); }} />
      </ListState>
    </Panel>
    {current && <ReviewPanel approval={current} key={current.id} afterReview={() => { setSelected(undefined); queue.reload(); }} />}
  </div>;
}

function ReviewPanel({ approval, afterReview }: { approval: Approval; afterReview: () => void }) {
  const [comment, setComment] = useState("");
  const [pending, setPending] = useState<Decision>();
  const [validation, setValidation] = useState("");
  const [mediaPage, setMediaPage] = useState(1);
  const media = useList<Media>("/media", { progressUpdateId: approval.id, unitId: approval.unitId, page: mediaPage, limit: 8 });
  const unit = useData<Unit>(`/units/${encodeURIComponent(approval.unitId)}`);
  const timezone = unit.data?.timezone;
  const delta = approval.progressPercent - approval.previousProgress;

  async function decide(decision: Decision) {
    if (decision === "revision" && !comment.trim()) {
      setValidation("Tulis komentar untuk menjelaskan revisi yang diperlukan.");
      return;
    }
    setValidation("");
    setPending(decision);
    try {
      await mutate("post", `/approvals/${encodeURIComponent(approval.id)}/decision`, { decision, comment: comment.trim() });
      media.reload();
      unit.reload();
      afterReview();
    } catch { /* The shared mutation handler shows the API message. */ }
    finally { setPending(undefined); }
  }

  return <Panel title={`${approval.unitCode} · ${approval.milestoneName}`} actions={<Link className="operation-table-link" href={`/units/${encodeURIComponent(approval.unitId)}`}>Detail unit <MoveUpRight size={15} /></Link>}>
    <div className="grid-two operation-review">
      <div className="stack">
        <div className="operation-inline"><StatusBadge status={approval.approvalStatus} /><span className="muted">{fmtDate(approval.updateDate, timezone, true)}</span></div>
        <dl className="operation-facts">
          <div><dt>Terakhir disetujui</dt><dd>{fmtNumber(approval.previousProgress, 1)}%</dd></div>
          <div><dt>Progres diusulkan</dt><dd>{fmtNumber(approval.progressPercent, 1)}%</dd></div>
          <div><dt>Perubahan</dt><dd>{delta > 0 && "+"}{fmtNumber(delta, 1)} poin persentase</dd></div>
          <div><dt>Pengawas lapangan</dt><dd>{approval.submittedBy}</dd></div>
        </dl>
        <div><h3>Catatan lapangan</h3><p className="muted operation-notes">{approval.notes || "Tidak ada catatan."}</p></div>
        <Field label="Komentar pemeriksaan" help="Wajib diisi jika meminta revisi.">
          <textarea placeholder="Tuliskan temuan atau alasan revisi" value={comment} rows={4} maxLength={3000} onChange={(e) => { setComment(e.target.value); setValidation(""); }} aria-invalid={Boolean(validation)} />
        </Field>
        {validation && <p className="operation-validation" role="alert">{validation}</p>}
        <div className="operation-actions"><button className="button button-primary" type="button" disabled={Boolean(pending)} onClick={() => decide("approved")}>
          <Check size={16} />{pending === "approved" ? "Menyetujui…" : "Setujui"}</button>
          <button className="button button-ghost" type="button" disabled={Boolean(pending)} onClick={() => decide("revision")}>
            <MessageSquare size={16} />{pending === "revision" ? "Mengirim…" : "Minta Revisi"}</button></div>
      </div>
      <div className="stack">
        <h3>Bukti foto dan lokasi</h3>
        <ListState loading={media.loading} error={media.error} empty={!media.data.length} onRetry={media.reload}>
          <MediaGallery items={media.data} timezone={timezone} />
          <OpenMap coordinate={media.data.find((image) => image.coordinate)?.coordinate} embed />
          <Pagination page={media.pagination?.page ?? mediaPage} totalPages={media.pagination?.totalPages ?? 1} onChange={setMediaPage} />
        </ListState>
      </div>
    </div>
  </Panel>;
}
