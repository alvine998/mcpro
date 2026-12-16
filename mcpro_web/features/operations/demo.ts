import { allowed, audit, demoDate, fail, list, ok, unitDetails, type DemoContext, type DemoStore } from "@/lib/demo/store";
import type { Role, Unit } from "@/lib/models";
import { progressReport, sampleDocument } from "./report-files";
import { documentCategories, ticketStatuses, visitStatuses } from "./types";
import type { Announcement, Decision, Payment, ProjectDocument, SiteVisit, Ticket, TicketStatus } from "./types";

const operationsRoles: Role[] = ["admin", "pm"];
const communicationRoles: Role[] = ["admin", "pm", "marketing"];
const reportRoles: Role[] = ["admin", "pm", "finance", "owner"];
const financeRoles: Role[] = ["admin", "finance"];
const documentRoles: Role[] = ["admin", "pm", "finance"];
const fileTypes = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

type StoredDocument = ProjectDocument & { file?: File; extension?: string };
type OperationsStore = {
  tickets: Ticket[];
  visits: SiteVisit[];
  payments: Payment[];
  documents: StoredDocument[];
  announcements: Announcement[];
};

const shared = globalThis as typeof globalThis & { mcproOperationsData?: WeakMap<DemoStore, OperationsStore> };
const operationsData = shared.mcproOperationsData ??= new WeakMap<DemoStore, OperationsStore>();

function operationsStore(store: DemoStore) {
  const cached = operationsData.get(store);
  if (cached) return cached;

  const examples = store.projects.flatMap((project) => store.units.filter((unit) => unit.projectId === project.id).slice(0, 2))
    .map((unit) => unitDetails(store, unit));
  const seeded: OperationsStore = { tickets: [], visits: [], payments: [], documents: [], announcements: [] };
  for (const [index, unit] of examples.entries()) {
    const defect = index % 2 === 1;
    const ticketDate = demoDate(defect ? 5 : -3);
    seeded.tickets.push({
      id: `ticket-${unit.id}`, ticketCode: `TKT-${String(index + 1).padStart(3, "0")}`, unitId: unit.id, unitCode: unit.code,
      type: defect ? "defect" : "complaint", status: defect ? "in_progress" : "open", priority: defect ? "medium" : "high",
      title: defect ? "Periksa kembali nat keramik ruang tamu" : "Konfirmasi keterlambatan pekerjaan fasad",
      description: defect ? "Temuan inspeksi lapangan pada sudut ruang tamu." : "Pembeli meminta informasi jadwal penyelesaian fasad unit.",
      targetDate: ticketDate, assignedTo: defect ? unit.supervisorName ?? "" : "",
      photoUrl: defect ? "/construction.webp" : undefined,
    });
    seeded.visits.push({
      id: `visit-${unit.id}`, unitId: unit.id, unitCode: unit.code, buyerName: unit.buyerName,
      visitDate: demoDate(index + 3),
      timeSlot: "09.00–11.00", visitorCount: defect ? 3 : 2, status: defect ? "confirmed" : "requested",
      notes: "Pembeli ingin meninjau progres unit dan area cluster.",
    });
    seeded.payments.push({
      id: `buyer-payment-${unit.id}`, unitId: unit.id, unitCode: unit.code, label: "Pembayaran struktur",
      party: "buyer", dueDate: demoDate(8), amount: 185_000_000, status: defect ? "paid" : "due_soon",
      linkedMilestone: unit.milestones[1]?.name ?? "Struktur", validatedProgress: 0,
    }, {
      id: `contractor-payment-${unit.id}`, unitId: unit.id, unitCode: unit.code, label: "Pencairan pekerjaan struktur",
      party: "contractor", dueDate: demoDate(13), amount: 92_500_000, status: "upcoming",
      linkedMilestone: unit.milestones[1]?.name ?? "Struktur", validatedProgress: 0,
    });
    const id = `document-${unit.id}`;
    seeded.documents.push({
      id, projectId: unit.projectId, unitId: unit.id, unitCode: unit.code,
      projectName: store.projects.find((project) => project.id === unit.projectId)?.name ?? "", category: defect ? "Denah" : "PPJB",
      title: defect ? `Denah unit ${unit.code}` : `PPJB unit ${unit.code}`, uploadedAt: `${demoDate(-8)}T06:00:00.000Z`,
      fileUrl: `/api/v1/documents/${id}/download`, verified: defect, archived: false,
    });
  }
  operationsData.set(store, seeded);
  return seeded;
}

export function demoOverdueComplaints(store: DemoStore) {
  return operationsStore(store).tickets.filter((ticket) =>
    ticket.type === "complaint" && ticket.status !== "resolved" && ticket.targetDate < demoDate());
}

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const permitted = (ctx: DemoContext, roles: Role[]) => roles.includes(ctx.user.role);
const scopedUnit = (ctx: DemoContext, unitId: string) => ctx.store.units.find((unit) => unit.id === unitId && allowed(ctx, unit.projectId));

function unitFilter(ctx: DemoContext, unit: Unit) {
  const { query } = ctx;
  const search = query.get("search")?.trim().toLocaleLowerCase("id-ID");
  const projectId = query.get("projectId");
  const clusterId = query.get("clusterId");
  const scheduleStatus = query.get("scheduleStatus") ?? query.get("status");
  const contractorName = query.get("contractorName");
  const supervisorId = query.get("supervisorId");
  const supervisorName = query.get("supervisorName");
  const dateFrom = query.get("dateFrom");
  const dateTo = query.get("dateTo");
  const handover = unit.estimatedHandover?.slice(0, 10);
  return allowed(ctx, unit.projectId)
    && (!projectId || unit.projectId === projectId)
    && (!clusterId || unit.clusterId === clusterId)
    && (!scheduleStatus || unit.scheduleStatus === scheduleStatus)
    && (!contractorName || (unit.contractorName ?? "").toLocaleLowerCase("id-ID").includes(contractorName.toLocaleLowerCase("id-ID")))
    && (!supervisorId || unit.supervisorId === supervisorId)
    && (!supervisorName || (unit.supervisorName ?? "").toLocaleLowerCase("id-ID").includes(supervisorName.toLocaleLowerCase("id-ID")))
    && (!dateFrom || (!!handover && handover >= dateFrom))
    && (!dateTo || (!!handover && handover <= dateTo))
    && (!search || Object.values(unit).some((value: unknown) => typeof value === "string" && value.toLocaleLowerCase("id-ID").includes(search)));
}

function unitRows<T extends { unitId: string }>(ctx: DemoContext, rows: T[]) {
  const unitId = ctx.query.get("unitId");
  const projectId = ctx.query.get("projectId");
  return rows.filter((row) => {
    const unit = scopedUnit(ctx, row.unitId);
    return unit && (!unitId || unitId === unit.id) && (!projectId || projectId === unit.projectId);
  });
}

async function approvalHandler(ctx: DemoContext) {
  if (ctx.user.role !== "pm") return fail("Antrian verifikasi hanya tersedia untuk Project Manager.", 403);
  const [, id, action] = ctx.path;
  if (ctx.method === "GET" && id === "pending" && !action) {
    const projectId = ctx.query.get("projectId");
    return list(ctx, ctx.store.approvals.filter((row) => row.approvalStatus === "pending_pm"
      && allowed(ctx, row.projectId) && (!projectId || projectId === row.projectId)));
  }
  if (ctx.method !== "POST" || action !== "decision" || !id) return undefined;

  const input = await ctx.json();
  const decision = text(input.decision) as Decision;
  const comment = text(input.comment);
  if (decision !== "approved" && decision !== "revision") return fail("Pilih keputusan yang valid.", 422);
  if (decision === "revision" && !comment) return fail("Komentar wajib diisi saat meminta revisi.", 422);
  const row = ctx.store.approvals.find((approval) => approval.id === id);
  if (!row || !allowed(ctx, row.projectId)) return fail("Update progres tidak ditemukan.", 404);
  if (row.approvalStatus !== "pending_pm") return fail("Update progres ini sudah ditinjau.", 409);
  const unit = scopedUnit(ctx, row.unitId);
  const milestone = unit?.milestones.find((item) => item.id === row.milestoneId);
  if (!unit || !milestone) return fail("Unit atau milestone tidak ditemukan.", 404);
  if (decision === "approved" && milestone.progressPercent !== row.previousProgress) {
    return fail("Progres milestone telah berubah. Muat ulang antrian sebelum menyetujui.", 409);
  }
  const before = { progressPercent: milestone.progressPercent, overallProgress: unit.overallProgress, approvalStatus: row.approvalStatus };
  const now = new Date().toISOString();
  row.approvalStatus = decision;
  row.comment = comment || undefined;
  if (decision === "approved") {
    milestone.progressPercent = row.progressPercent;
    milestone.status = row.progressPercent >= 100 ? "completed" : row.progressPercent > 0 ? "in_progress" : "pending";
    milestone.approvalStatus = "approved";
    milestone.pmComment = undefined;
    milestone.notes = row.notes;
    milestone.actualEnd = milestone.status === "completed" ? row.updateDate : undefined;
    if (row.subItemIdsCompleted) {
      for (const item of milestone.subItems) {
        item.completed = row.subItemIdsCompleted.includes(item.id);
        item.updatedAt = item.completed ? row.updateDate : undefined;
      }
    }
    unit.overallProgress = Math.round(unit.milestones.reduce((total, item) => total + item.progressPercent * item.weightPercent / 100, 0));
    unit.currentStageName = unit.milestones.find((item) => item.status === "in_progress")?.name
      ?? unit.milestones.find((item) => item.status === "pending")?.name
      ?? unit.milestones.at(-1)?.name;
    unit.scheduleStatus = unit.overallProgress >= 100 ? "completed" : unit.plannedProgress - unit.overallProgress > 10
      ? "delayed" : unit.overallProgress === 0 ? "not_started" : "on_track";
    if (unit.scheduleStatus !== "delayed") unit.delayDays = 0;
    unit.lastUpdatedAt = now;
    for (const userId of unit.buyerIds ?? []) {
      ctx.store.notifications.push({
        id: crypto.randomUUID(), title: `Pembaruan progres ${unit.code}`, body: `${milestone.name} disetujui dengan progres ${row.progressPercent}%.`,
        category: "progress", createdAt: now, read: false, projectId: unit.projectId, unitId: unit.id, userId,
      });
    }
  }
  for (const media of ctx.store.media) {
    if (media.progressUpdateId === row.id) media.approvalStatus = decision;
  }
  audit(ctx, decision, "progress_update", unit.id, row.projectId, { before, after: {
    approvalId: row.id, approvalStatus: decision, milestoneName: milestone.name, progressPercent: milestone.progressPercent,
    proposedProgress: row.progressPercent, overallProgress: unit.overallProgress, comment: comment || undefined,
  } });
  return ok(row, decision === "approved" ? "Progres disetujui dan dipublikasikan." : "Permintaan revisi telah dicatat.");
}

async function announcementsHandler(ctx: DemoContext, store: OperationsStore) {
  if (!permitted(ctx, communicationRoles)) return fail("Akses pengumuman dibatasi.", 403);
  if (ctx.method === "GET" && ctx.path[1] === "channels") {
    return ok(["push", "whatsapp", "email"]);
  }
  if (ctx.method !== "POST" || ctx.path.length !== 1) return undefined;

  const input = await ctx.json();
  const title = text(input.title);
  const body = text(input.body);
  const audience = text(input.audience);
  const projectId = text(input.projectId);
  const clusterId = text(input.clusterId);
  const unitId = text(input.unitId);
  const channels = Array.isArray(input.channels) ? [...new Set(input.channels.map(text))] : [];
  if (!title || !body || !channels.length || channels.some((channel) => !["push", "whatsapp", "email"].includes(channel))) {
    return fail("Isi judul, pesan, dan setidaknya satu kanal yang tersedia.", 422);
  }
  if (!["all", "project", "cluster", "unit"].includes(audience)) return fail("Segmen penerima tidak valid.", 422);
  if (audience !== "all" && (!projectId || !allowed(ctx, projectId) || !ctx.store.projects.some((project) => project.id === projectId))) {
    return fail("Pilih proyek dalam cakupan akun.", 422);
  }
  if (audience === "cluster" && !ctx.store.clusters.some((cluster) => cluster.id === clusterId && cluster.projectId === projectId)) {
    return fail("Pilih cluster/blok dari proyek tersebut.", 422);
  }
  if (audience === "unit" && scopedUnit(ctx, unitId)?.projectId !== projectId) return fail("Pilih unit dari proyek tersebut.", 422);

  const recipients = new Set(ctx.store.units.filter((unit) => allowed(ctx, unit.projectId)
      && (audience === "all" || unit.projectId === projectId)
      && (audience !== "cluster" || unit.clusterId === clusterId)
      && (audience !== "unit" || unit.id === unitId))
    .flatMap((unit) => unit.buyerIds ?? [])
    .filter((userId) => ctx.store.users.some((user) => user.id === userId && user.role === "buyer" && user.active !== false)));
  if (recipients.size === 0) return fail("Segmen tersebut belum memiliki pembeli aktif.", 422);
  const record: Announcement = {
    id: crypto.randomUUID(), title, body, channels, audience: audience as Announcement["audience"],
    projectId: audience !== "all" ? projectId : undefined,
    clusterId: audience === "cluster" ? clusterId : undefined,
    unitId: audience === "unit" ? unitId : undefined,
    createdAt: new Date().toISOString(),
  };
  store.announcements.unshift(record);
  if (channels.includes("push")) {
    for (const userId of recipients) {
      ctx.store.notifications.push({
        id: crypto.randomUUID(), title, body, userId, category: "announcement", createdAt: record.createdAt,
        read: false, projectId: record.projectId, unitId: record.unitId,
      });
    }
  }
  audit(ctx, "create", "announcement", record.id, record.projectId);
  return ok(record, `Pengumuman simulasi dicatat untuk ${recipients.size} pembeli.`, 201);
}

async function ticketsHandler(ctx: DemoContext, store: OperationsStore) {
  if (!permitted(ctx, operationsRoles)) return fail("Akses tiket dibatasi.", 403);
  const [, id] = ctx.path;
  if (ctx.method === "GET" && !id) {
    const status = ctx.query.get("status");
    const type = ctx.query.get("type");
    const rows = unitRows(ctx, store.tickets).filter((ticket) => (!status || ticket.status === status) && (!type || ticket.type === type));
    return list(ctx, rows);
  }
  if (ctx.method !== "PATCH" || !id) return undefined;
  const ticket = store.tickets.find((item) => item.id === id);
  const unit = ticket && scopedUnit(ctx, ticket.unitId);
  if (!ticket || !unit) return fail("Tiket tidak ditemukan.", 404);
  const input = await ctx.json();
  const status = text(input.status);
  if (!Object.hasOwn(ticketStatuses, status)) return fail("Status tiket tidak valid.", 422);
  ticket.status = status as TicketStatus;
  ticket.assignedTo = text(input.assignedTo);
  const reply = text(input.reply);
  if (reply) ticket.lastReply = reply;
  audit(ctx, "update", "ticket", ticket.id, unit.projectId);
  return ok(ticket, "Tiket berhasil diperbarui.");
}

async function visitsHandler(ctx: DemoContext, store: OperationsStore) {
  if (!permitted(ctx, communicationRoles)) return fail("Akses kunjungan dibatasi.", 403);
  const [, id] = ctx.path;
  if (ctx.method === "GET" && !id) {
    const status = ctx.query.get("status");
    return list(ctx, unitRows(ctx, store.visits).filter((visit) => !status || visit.status === status));
  }
  if (ctx.method !== "PATCH" || !id) return undefined;
  const visit = store.visits.find((item) => item.id === id);
  const unit = visit && scopedUnit(ctx, visit.unitId);
  if (!visit || !unit) return fail("Permintaan kunjungan tidak ditemukan.", 404);
  const { status } = await ctx.json();
  if (status !== "confirmed" && status !== "cancelled") return fail("Keputusan kunjungan tidak valid.", 422);
  if (visit.status !== "requested") return fail("Permintaan kunjungan sudah ditinjau.", 409);
  visit.status = status as keyof typeof visitStatuses;
  audit(ctx, "update", "site_visit", visit.id, unit.projectId);
  return ok(visit, status === "confirmed" ? "Kunjungan dikonfirmasi." : "Permintaan kunjungan ditolak.");
}

async function documentsHandler(ctx: DemoContext, store: OperationsStore) {
  if (!permitted(ctx, documentRoles)) return fail("Akses dokumen dibatasi.", 403);
  const [, id, action] = ctx.path;
  if (ctx.method === "GET" && !id) {
    const { query } = ctx;
    const projectId = query.get("projectId");
    const unitId = query.get("unitId");
    const archived = query.get("archived") === "true";
    const category = query.get("category");
    return list(ctx, store.documents.filter((document) => allowed(ctx, document.projectId)
      && (!projectId || projectId === document.projectId) && (!unitId || unitId === document.unitId)
      && (!category || category === document.category) && document.archived === archived)
      .map(({ file, extension, ...remaining }) => ({ ...remaining, fileSize: file?.size, fileType: extension })));
  }
  const record = id ? store.documents.find((item) => item.id === id && allowed(ctx, item.projectId)) : undefined;
  if (id && !record) return fail("Dokumen tidak ditemukan.", 404);
  if (ctx.method === "GET" && action === "download" && record) {
    const filename = `${record.title.replace(/[^a-zA-Z0-9 _-]/g, "_").slice(0, 95)}.${record.extension ?? "pdf"}`;
    if (!record.file) return sampleDocument(record.title, filename);
    return new Response(await record.file.arrayBuffer(), {
      headers: { "Content-Type": record.file.type, "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" },
    });
  }
  if (!permitted(ctx, operationsRoles)) return fail("Akun ini hanya dapat membaca dokumen.", 403);
  if (ctx.method === "POST" && !id) {
    const form = await ctx.form();
    const projectId = text(form.get("projectId"));
    const unitId = text(form.get("unitId"));
    const unit = unitId ? scopedUnit(ctx, unitId) : undefined;
    const project = ctx.store.projects.find((item) => item.id === projectId && allowed(ctx, projectId));
    const title = text(form.get("title"));
    const category = text(form.get("category")) as ProjectDocument["category"];
    const file = form.get("file");
    if (!project || (unitId && unit?.projectId !== projectId)) return fail("Pilih proyek dan unit dalam cakupan akun.", 422);
    if (!title || !documentCategories.includes(category)) return fail("Masukkan judul dan kategori dokumen.", 422);
    if (!(file instanceof File) || !Object.hasOwn(fileTypes, file.type) || file.size === 0 || file.size > 10 * 1024 * 1024) {
      return fail("Pilih berkas PDF, JPG, PNG, atau WebP dengan ukuran maksimal 10 MB.", 422);
    }
    const id = crypto.randomUUID();
    const document: ProjectDocument = {
      id, projectId, unitId: unit?.id, unitCode: unit?.code, projectName: project.name, category, title,
      uploadedAt: new Date().toISOString(), fileUrl: `/api/v1/documents/${id}/download`, verified: false, archived: false,
    };
    store.documents.unshift({ ...document, file, extension: fileTypes[file.type as keyof typeof fileTypes] });
    audit(ctx, "create", "document", document.id, projectId);
    return ok(document, "Dokumen berhasil diunggah.", 201);
  }
  if (ctx.method === "PATCH" && record && !action) {
    const input = await ctx.json();
    if (typeof input.verified !== "boolean" && typeof input.archived !== "boolean") return fail("Aksi dokumen tidak valid.", 422);
    if (typeof input.verified === "boolean") record.verified = input.verified;
    if (typeof input.archived === "boolean") record.archived = input.archived;
    audit(ctx, "update", "document", record.id, record.projectId);
    const { file, extension, ...document } = record;
    return ok({ ...document, fileSize: file?.size, fileType: extension }, "Dokumen berhasil diperbarui.");
  }
}

export async function handleOperations(ctx: DemoContext): Promise<Response | undefined> {
  const [endpoint, id] = ctx.path;
  if (endpoint === "approvals") return approvalHandler(ctx);
  if (endpoint === "reports" && id === "export" && ctx.method === "GET") {
    if (!permitted(ctx, reportRoles)) return fail("Akses laporan dibatasi.", 403);
    const format = ctx.query.get("format");
    if (format !== "excel" && format !== "pdf") return fail("Format laporan tidak valid.", 422);
    const statusNames = { not_started: "Belum mulai", on_track: "Sesuai jadwal", delayed: "Terlambat", completed: "Selesai" };
    const sortBy = ctx.query.get("sortBy");
    const sortOrder = ctx.query.get("sortOrder") === "desc" ? -1 : 1;
    const entries = ctx.store.units.map((unit) => unitDetails(ctx.store, unit)).filter((unit) => unitFilter(ctx, unit));
    const collator = new Intl.Collator("id", { numeric: true, sensitivity: "base" });
    const rowSortValue = (unit: Unit): string | number => {
      if (sortBy === "overallProgress" || sortBy === "delayDays") return unit[sortBy];
      if (sortBy === "estimatedHandover") return unit.estimatedHandover ?? "";
      return unit.code;
    };
    entries.sort((a, b) => {
      const first = rowSortValue(a);
      const second = rowSortValue(b);
      return sortOrder * (typeof first === "number" && typeof second === "number"
        ? first - second : collator.compare(String(first), String(second)));
    });
    const rows = entries.map((unit) => {
      return {
        code: unit.code, project: unit.projectName ?? "", cluster: [unit.clusterName, unit.blockName].filter(Boolean).join(" / "),
        contractor: unit.contractorName ?? "", actual: unit.overallProgress, planned: unit.plannedProgress,
        status: statusNames[unit.scheduleStatus], delayDays: unit.delayDays,
      };
    });
    return progressReport(format, rows);
  }
  if (!["announcements", "tickets", "site-visits", "documents", "payments"].includes(endpoint)) return undefined;

  const store = operationsStore(ctx.store);
  if (endpoint === "announcements") return announcementsHandler(ctx, store);
  if (endpoint === "tickets") return ticketsHandler(ctx, store);
  if (endpoint === "site-visits") return visitsHandler(ctx, store);
  if (endpoint === "documents") return documentsHandler(ctx, store);
  if (endpoint === "payments" && ctx.method === "GET" && !id) {
    if (!permitted(ctx, financeRoles)) return fail("Akses termin dibatasi.", 403);
    const party = ctx.query.get("party");
    return list(ctx, unitRows(ctx, store.payments).filter((payment) => !party || payment.party === party).map((payment) => {
      const unit = ctx.store.units.find((item) => item.id === payment.unitId);
      const stage = unit?.milestones.find((milestone) => milestone.name === payment.linkedMilestone);
      return { ...payment, validatedProgress: stage?.progressPercent ?? 0 };
    }));
  }
}
