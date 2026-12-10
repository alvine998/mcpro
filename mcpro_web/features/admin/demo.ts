import { randomUUID } from "node:crypto";
import { roleNames } from "@/lib/access";
import { allowed, fail, list, ok, unitDetails, type DemoContext, type DemoStore } from "@/lib/demo/store";
import type { Cluster, Profile, Project, Unit, UnitType } from "@/lib/models";
import { importUnits } from "./demo-import";
import {
  coordinates, date, newUnit, number, required, same, scopedProject, string, stringArray,
  track, unitInput, updateSchedule, ValidationError, type Payload,
} from "./demo-validation";
import { defaultMilestones, roles, type Template, type TemplateItem } from "./model";

const templateStores = new WeakMap<DemoStore, Template[]>();

function templatesFor(store: DemoStore) {
  const previous = templateStores.get(store);
  if (previous) return previous;
  const templates = store.unitTypes.filter((type) => type.name === "Tipe 60").map((type) => ({
    id: `template-${type.id}`, projectId: type.projectId, unitTypeId: type.id, name: "Milestone Konstruksi Standar",
    items: structuredClone(defaultMilestones),
  }));
  templateStores.set(store, templates);
  return templates;
}

const resourceNames = {
  projects: "Proyek",
  clusters: "Cluster/blok",
  "unit-types": "Tipe unit",
  units: "Unit",
  users: "Pengguna",
  "milestone-templates": "Template milestone",
} as const;

type Resource = keyof typeof resourceNames;

const entityNames: Record<Resource, string> = {
  projects: "project", clusters: "cluster", "unit-types": "unit_type",
  units: "unit", users: "user", "milestone-templates": "milestone_template",
};

function save<T extends { id: string; projectId?: string }>(ctx: DemoContext, resource: Resource, entries: T[], next: T, prior?: T) {
  entries.splice(prior ? entries.indexOf(prior) : entries.length, prior ? 1 : 0, next);
  track(ctx, prior ? "Memperbarui data" : "Membuat data", entityNames[resource], next.id,
    next.projectId ?? (resource === "projects" ? next.id : undefined), prior, next);
  return ok(next, `${resourceNames[resource]} berhasil ${prior ? "diperbarui" : "ditambahkan"}.`, prior ? 200 : 201);
}

function remove<T extends { id: string; projectId?: string }>(ctx: DemoContext, resource: Resource, entries: T[], target: T) {
  entries.splice(entries.indexOf(target), 1);
  track(ctx, "Menghapus data", entityNames[resource], target.id, target.projectId ?? (resource === "projects" ? target.id : undefined), target);
  return ok(null, `${resourceNames[resource]} berhasil dihapus.`);
}

function projectRecord(ctx: DemoContext, data: Payload, id: string, prior?: Project) {
  const code = required(data, "code", "Kode proyek", 20);
  if (ctx.store.projects.some((entry) => entry.id !== id && same(code, entry.code))) {
    throw new ValidationError("Kode proyek sudah terdaftar.", 409);
  }
  const timezone = string(data.timezone);
  if (timezone !== "Asia/Jakarta" && timezone !== "Asia/Makassar" && timezone !== "Asia/Jayapura") {
    throw new ValidationError("Pilih zona waktu proyek WIB, WITA, atau WIT.");
  }
  const next: Project = {
    ...prior, id, code, name: required(data, "name", "Nama proyek"), address: required(data, "address", "Alamat", 500),
    timezone, ...coordinates(data, true),
  };
  return save(ctx, "projects", ctx.store.projects, next, prior);
}

function clusterRecord(ctx: DemoContext, data: Payload, id: string, prior?: Cluster) {
  const projectId = required(data, "projectId", "Proyek");
  scopedProject(ctx, projectId);
  const clusterName = required(data, "clusterName", "Nama cluster");
  const blockName = required(data, "blockName", "Nama blok");
  if (ctx.store.clusters.some((entry) => entry.id !== id && entry.projectId === projectId && same(entry.clusterName, clusterName) && same(entry.blockName, blockName))) {
    throw new ValidationError("Cluster/blok sudah terdaftar di proyek ini.", 409);
  }
  if (prior && prior.projectId !== projectId && ctx.store.units.some((unit) => unit.clusterId === id)) {
    throw new ValidationError("Pindahkan unit dari cluster/blok ini sebelum mengubah proyeknya.", 409);
  }
  return save(ctx, "clusters", ctx.store.clusters, { ...prior, id, projectId, clusterName, blockName }, prior);
}

function typeRecord(ctx: DemoContext, data: Payload, id: string, prior?: UnitType) {
  const projectId = required(data, "projectId", "Proyek");
  scopedProject(ctx, projectId);
  const name = required(data, "name", "Nama tipe");
  const specs = string(data.specs);
  if (specs.length > 2_000) throw new ValidationError("Spesifikasi maksimal 2.000 karakter.");
  if (ctx.store.unitTypes.some((entry) => entry.id !== id && entry.projectId === projectId && same(entry.name, name))) {
    throw new ValidationError("Nama tipe unit sudah terdaftar di proyek ini.", 409);
  }
  if (prior && prior.projectId !== projectId && (ctx.store.units.some((unit) => unit.unitTypeId === id) || templatesFor(ctx.store).some((template) => template.unitTypeId === id))) {
    throw new ValidationError("Pindahkan unit dan template dari tipe ini sebelum mengubah proyeknya.", 409);
  }
  return save(ctx, "unit-types", ctx.store.unitTypes, {
    ...prior, id, projectId, name, landAreaM2: number(data.landAreaM2, 0.01, 100_000, "Luas tanah"),
    buildingAreaM2: number(data.buildingAreaM2, 0.01, 100_000, "Luas bangunan"), specs,
  }, prior);
}

function unitRecord(ctx: DemoContext, data: Payload, id: string, prior?: Unit) {
  const input = unitInput(ctx, data, prior);
  const template = templatesFor(ctx.store).find((item) => item.unitTypeId === input.unitTypeId);
  const next = prior ? { ...prior, ...input, coordinate: undefined, lastUpdatedAt: new Date().toISOString() } : newUnit(id, input, template);
  if (prior && prior.unitTypeId !== input.unitTypeId && prior.milestones.every((stage) => !stage.progressPercent && !stage.plannedStart)
    && !ctx.store.approvals.some((update) => update.unitId === id)) {
    const defaults = newUnit(id, input, template);
    next.milestones = defaults.milestones;
    next.currentStageName = defaults.currentStageName;
  }
  return save(ctx, "units", ctx.store.units, next, prior);
}

function userRecord(ctx: DemoContext, data: Payload, id: string, prior?: Profile) {
  const role = roles.find(([value]) => value === data.role)?.[0];
  if (!role) throw new ValidationError("Pilih peran pengguna.");
  const email = required(data, "email", "Email").toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ValidationError("Masukkan alamat email yang valid.");
  if (ctx.store.users.some((entry) => entry.id !== id && same(entry.email, email))) {
    throw new ValidationError("Email sudah terdaftar.", 409);
  }
  if (typeof data.active !== "boolean") throw new ValidationError("Status akun tidak valid.");
  if (ctx.user.id === id && (role !== "admin" || !data.active)) {
    throw new ValidationError("Akun Admin yang sedang digunakan tidak dapat dinonaktifkan atau diubah perannya.", 409);
  }
  const projectIds = role === "admin" || role === "owner" ? ["*"] : stringArray(data.projectIds, "Cakupan proyek");
  if (!projectIds.length) throw new ValidationError("Pilih setidaknya satu proyek untuk pengguna ini.");
  if (role !== "admin" && role !== "owner") {
    for (const projectId of projectIds) scopedProject(ctx, projectId);
  }
  const scopedUnit = ctx.store.units.find((unit) => (
    unit.supervisorId === id && (role !== "field_supervisor" || !data.active || !projectIds.includes(unit.projectId))
  ) || (
    unit.buyerIds?.includes(id) && (role !== "buyer" || !data.active || !projectIds.includes(unit.projectId))
  ));
  if (scopedUnit) throw new ValidationError(`Lepaskan penugasan pengguna pada unit ${scopedUnit.code} sebelum mengubah akses ini.`, 409);
  const phone = string(data.phone);
  if (phone && !/^\+?[0-9\s()-]{8,24}$/.test(phone)) throw new ValidationError("Nomor HP tidak valid.");
  return save(ctx, "users", ctx.store.users, {
    id, email, role, roleLabel: roleNames[role], projectIds, active: data.active, phone,
    name: required(data, "name", "Nama lengkap"),
  }, prior);
}

function decodeItems(raw: unknown): TemplateItem[] {
  if (!Array.isArray(raw) || raw.length !== 7) throw new ValidationError("Template wajib berisi tujuh tahap konstruksi.");
  const items = raw.map((item: Payload) => {
    if (!item || typeof item !== "object") throw new ValidationError("Tahap milestone tidak valid.");
    const checklist = stringArray(item.checklist, "Checklist", 30);
    if (!checklist.length || checklist.some((label) => label.length > 160)) {
      throw new ValidationError("Setiap tahap perlu checklist dengan maksimal 160 karakter per item.");
    }
    const weightPercent = number(item.weightPercent, 0.01, 100, "Bobot");
    if (Math.abs(Math.round(weightPercent * 100) - weightPercent * 100) > 1e-8) {
      throw new ValidationError("Bobot menggunakan maksimal dua angka desimal.");
    }
    return { name: required(item, "name", "Nama tahap"), weightPercent, checklist };
  });
  if (items.reduce((sum, item) => sum + Math.round(item.weightPercent * 100), 0) !== 10_000) {
    throw new ValidationError("Total bobot milestone harus 100%.");
  }
  if (items.some((item, index) => items.some((other, position) => position < index && same(item.name, other.name)))) {
    throw new ValidationError("Nama tahap pada template harus unik.");
  }
  return items;
}

function templateRecord(ctx: DemoContext, data: Payload, id: string, prior?: Template, source?: Template) {
  const projectId = required(data, "projectId", "Proyek");
  const unitTypeId = required(data, "unitTypeId", "Tipe unit");
  scopedProject(ctx, projectId);
  if (source?.unitTypeId === unitTypeId) throw new ValidationError("Pilih tipe unit yang berbeda untuk duplikasi.");
  if (!ctx.store.unitTypes.some((entry) => entry.id === unitTypeId && entry.projectId === projectId)) {
    throw new ValidationError("Tipe unit tidak terdaftar di proyek ini.");
  }
  const templates = templatesFor(ctx.store);
  if (templates.some((entry) => entry.id !== id && entry.unitTypeId === unitTypeId)) {
    throw new ValidationError("Tipe unit ini sudah memiliki template milestone.", 409);
  }
  return save(ctx, "milestone-templates", templates, {
    id, projectId, unitTypeId, name: required(data, "name", "Nama template"),
    items: source ? structuredClone(source.items) : decodeItems(data.items),
  }, prior);
}

function assignment(ctx: DemoContext, unit: Unit, data: Payload) {
  const supervisorId = string(data.supervisorId);
  const contractorName = string(data.contractorName);
  if (contractorName.length > 160) throw new ValidationError("Nama kontraktor maksimal 160 karakter.");
  if (supervisorId && supervisorId !== unit.supervisorId && !ctx.store.users.some((user) => user.id === supervisorId
    && user.role === "field_supervisor" && user.active !== false && user.projectIds.includes(unit.projectId))) {
    throw new ValidationError("Pengawas lapangan tidak aktif atau tidak memiliki akses ke proyek ini.");
  }
  const buyerIds = stringArray(data.buyerIds, "Buyer");
  const buyers = ctx.store.users.filter((user) => buyerIds.includes(user.id) && user.role === "buyer" && user.active !== false);
  if (buyers.length !== buyerIds.length) throw new ValidationError("Salah satu buyer tidak ditemukan atau tidak aktif.");
  const inviteChannel = string(data.inviteChannel);
  if (inviteChannel && inviteChannel !== "email" && inviteChannel !== "whatsapp") {
    throw new ValidationError("Kanal undangan tidak valid.");
  }
  const recipients = buyers.filter((buyer) => !unit.buyerIds?.includes(buyer.id));
  if (inviteChannel === "whatsapp" && recipients.some((buyer) => !buyer.phone)) {
    throw new ValidationError("Semua buyer baru perlu nomor HP untuk menerima undangan WhatsApp.");
  }

  const next = {
    ...unit, supervisorId: supervisorId || undefined, supervisorName: undefined, buyerName: undefined,
    contractorName, buyerIds, lastUpdatedAt: new Date().toISOString(),
  };
  ctx.store.units[ctx.store.units.indexOf(unit)] = next;
  for (const buyer of buyers) {
    if (!buyer.projectIds.includes(unit.projectId)) buyer.projectIds = [...buyer.projectIds, unit.projectId];
  }
  track(ctx, "Memperbarui penugasan", "unit", unit.id, unit.projectId, unit, next);
  if (inviteChannel && recipients.length) {
    track(ctx, "Menyimulasikan undangan buyer", "invitation", unit.id, unit.projectId, undefined,
      { channel: inviteChannel, buyerIds: recipients.map(({ id }) => id), deliveryStatus: "simulated" });
  }
  return ok(unitDetails(ctx.store, next), inviteChannel && recipients.length
    ? "Penugasan tersimpan. Undangan dicatat dalam mode demo." : "Penugasan unit tersimpan.");
}

function assignBlock(ctx: DemoContext, data: Payload) {
  const clusterId = required(data, "clusterId", "Cluster/blok");
  const cluster = requireTarget(ctx, ctx.store.clusters, clusterId);
  const supervisorId = string(data.supervisorId);
  const contractorName = string(data.contractorName);
  if (!supervisorId && !contractorName) throw new ValidationError("Isi pengawas lapangan atau kontraktor yang akan ditugaskan.");
  if (contractorName.length > 160) throw new ValidationError("Nama kontraktor maksimal 160 karakter.");
  if (supervisorId && !ctx.store.users.some((user) => user.id === supervisorId && user.role === "field_supervisor"
    && user.active !== false && user.projectIds.includes(cluster.projectId))) {
    throw new ValidationError("Pengawas lapangan tidak aktif atau tidak memiliki akses ke proyek ini.");
  }
  const targets = ctx.store.units.filter((unit) => unit.clusterId === clusterId && unit.projectId === cluster.projectId);
  if (!targets.length) throw new ValidationError("Belum ada unit di blok ini.", 404);
  for (const unit of targets) {
    const next = {
      ...unit, contractorName: contractorName || unit.contractorName,
      supervisorId: supervisorId || unit.supervisorId, lastUpdatedAt: new Date().toISOString(),
    };
    ctx.store.units[ctx.store.units.indexOf(unit)] = next;
    track(ctx, "Memperbarui penugasan blok", "unit", unit.id, unit.projectId, unit, next);
  }
  return ok({ updated: targets.length }, `Penugasan tersimpan untuk ${targets.length} unit.`);
}

function baseline(ctx: DemoContext, data: Payload) {
  const unitId = string(data.unitId);
  const clusterId = string(data.clusterId);
  if (Boolean(unitId) === Boolean(clusterId)) throw new ValidationError("Pilih satu unit atau satu cluster/blok.");
  const cluster = clusterId ? ctx.store.clusters.find((entry) => entry.id === clusterId) : undefined;
  if (clusterId && !cluster) throw new ValidationError("Cluster/blok tidak ditemukan.", 404);
  if (cluster) scopedProject(ctx, cluster.projectId);
  const targets = ctx.store.units.filter((unit) => unitId ? unit.id === unitId : unit.clusterId === clusterId);
  if (!targets.length) throw new ValidationError("Unit tujuan tidak ditemukan.", 404);
  const milestoneOrder = number(data.milestoneOrder, 1, 7, "Tahap milestone");
  const plannedStart = date(data.plannedStart, "Tanggal mulai");
  const plannedEnd = date(data.plannedEnd, "Target selesai");
  if (plannedEnd < plannedStart) throw new ValidationError("Target selesai harus sama atau sesudah tanggal mulai.");
  const updates = targets.map((unit) => {
    const project = scopedProject(ctx, unit.projectId);
    if (!unit.milestones.some((milestone) => milestone.order === milestoneOrder)) {
      throw new ValidationError(`Tahap milestone tidak tersedia untuk unit ${unit.code}.`, 409);
    }
    const milestones = unit.milestones.map((milestone) => milestone.order === milestoneOrder ? { ...milestone, plannedStart, plannedEnd } : milestone);
    return updateSchedule({ ...unit, milestones, lastUpdatedAt: new Date().toISOString() }, project.timezone);
  });
  targets.forEach((unit, index) => {
    const next = updates[index];
    ctx.store.units[ctx.store.units.indexOf(unit)] = next;
    track(ctx, "Memperbarui baseline", "unit", unit.id, unit.projectId, unit.milestones, next.milestones);
  });
  return ok({ updated: updates.length }, `Baseline tersimpan untuk ${updates.length} unit.`);
}

function requireTarget<T extends { id: string; projectId?: string }>(ctx: DemoContext, entries: T[], id: string) {
  const item = entries.find((entry) => entry.id === id);
  if (!item) throw new ValidationError("Data tidak ditemukan.", 404);
  if (item.projectId) scopedProject(ctx, item.projectId);
  return item;
}

function deleteRecord(ctx: DemoContext, resource: Resource, id: string) {
  const store = ctx.store;
  switch (resource) {
    case "projects": {
      const item = scopedProject(ctx, id);
      if (store.clusters.some((row) => row.projectId === id) || store.unitTypes.some((row) => row.projectId === id)
        || store.units.some((row) => row.projectId === id)) {
        throw new ValidationError("Hapus cluster, tipe, dan unit dari proyek ini terlebih dahulu.", 409);
      }
      store.users.forEach((user) => { user.projectIds = user.projectIds.filter((projectId) => projectId !== id); });
      return remove(ctx, resource, store.projects, item);
    }
    case "clusters": {
      const item = requireTarget(ctx, store.clusters, id);
      if (store.units.some((unit) => unit.clusterId === id)) throw new ValidationError("Cluster/blok masih terhubung dengan unit.", 409);
      return remove(ctx, resource, store.clusters, item);
    }
    case "unit-types": {
      const item = requireTarget(ctx, store.unitTypes, id);
      if (store.units.some((unit) => unit.unitTypeId === id) || templatesFor(store).some((template) => template.unitTypeId === id)) {
        throw new ValidationError("Tipe ini masih terhubung dengan unit atau template.", 409);
      }
      return remove(ctx, resource, store.unitTypes, item);
    }
    case "units": {
      const item = requireTarget(ctx, store.units, id);
      if (item.overallProgress > 0 || item.buyerIds?.length || store.media.some((media) => media.unitId === id)
        || store.approvals.some((approval) => approval.unitId === id)) throw new ValidationError("Unit masih memiliki progres, media, atau buyer terhubung.", 409);
      return remove(ctx, resource, store.units, item);
    }
    case "users": {
      const item = requireTarget(ctx, store.users, id);
      if (id === ctx.user.id) throw new ValidationError("Akun yang sedang digunakan tidak dapat dihapus.", 409);
      if (store.units.some((unit) => unit.supervisorId === id || unit.buyerIds?.includes(id))) {
        throw new ValidationError("Lepaskan penugasan pengguna sebelum menghapus akun.", 409);
      }
      for (const [token, session] of store.sessions) {
        if (session.userId === id) store.sessions.delete(token);
      }
      return remove(ctx, resource, store.users, item);
    }
    case "milestone-templates": {
      const entries = templatesFor(store);
      return remove(ctx, resource, entries, requireTarget(ctx, entries, id));
    }
  }
}

async function dispatchAdmin(ctx: DemoContext) {
  const [resource, id, action] = ctx.path;
  const { method, store } = ctx;
  const isMasterResource = Object.hasOwn(resourceNames, resource);
  const isOrdinaryWrite = isMasterResource && (ctx.path.length === 1 && method === "POST"
    || ctx.path.length === 2 && (method === "PUT" || method === "PATCH" || method === "DELETE"));
  const isExtension = (resource === "units" && method === "POST" && (id === "import" || id === "assignments" || action === "assign"))
    || resource === "baseline-schedules" || resource === "milestone-templates";
  if (!isOrdinaryWrite && !isExtension) return undefined;
  if (ctx.user.role !== "admin" || ctx.user.active === false) return fail("Akses Admin diperlukan.", 403);

  if (resource === "milestone-templates" && method === "GET") {
    const templates = templatesFor(store);
    if (id) return ok(requireTarget(ctx, templates, id));
    const projectId = ctx.query.get("projectId");
    return list(ctx, templates.filter((entry) => allowed(ctx, entry.projectId) && (!projectId || entry.projectId === projectId)));
  }
  if (resource === "units" && id === "import" && method === "POST" && ctx.path.length === 2) {
    return importUnits(ctx, templatesFor(store));
  }
  if (resource === "units" && id === "assignments" && method === "POST" && ctx.path.length === 2) {
    return assignBlock(ctx, await ctx.json());
  }
  if (resource === "units" && id && action === "assign" && method === "POST" && ctx.path.length === 3) {
    const data = await ctx.json();
    return assignment(ctx, requireTarget(ctx, store.units, id), data);
  }
  if (resource === "baseline-schedules" && method === "POST" && ctx.path.length === 1) {
    return baseline(ctx, await ctx.json());
  }
  if (resource === "milestone-templates" && id && action === "duplicate" && method === "POST" && ctx.path.length === 3) {
    return templateRecord(ctx, await ctx.json(), randomUUID(), undefined, requireTarget(ctx, templatesFor(store), id));
  }
  if (!isOrdinaryWrite) return fail("Rute pengelolaan data tidak tersedia.", 404);

  if (method === "DELETE") return deleteRecord(ctx, resource as Resource, id);
  const data = await ctx.json();
  const entryId = id ?? randomUUID();
  switch (resource) {
    case "projects": return projectRecord(ctx, data, entryId, id ? scopedProject(ctx, id) : undefined);
    case "clusters": return clusterRecord(ctx, data, entryId, id ? requireTarget(ctx, store.clusters, id) : undefined);
    case "unit-types": return typeRecord(ctx, data, entryId, id ? requireTarget(ctx, store.unitTypes, id) : undefined);
    case "units": return unitRecord(ctx, data, entryId, id ? requireTarget(ctx, store.units, id) : undefined);
    case "users": return userRecord(ctx, data, entryId, id ? requireTarget(ctx, store.users, id) : undefined);
    case "milestone-templates": return templateRecord(ctx, data, entryId, id ? requireTarget(ctx, templatesFor(store), id) : undefined);
    default: return undefined;
  }
}

export async function handleAdmin(ctx: DemoContext) {
  try {
    return await dispatchAdmin(ctx);
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    return fail(error.message, error.status);
  }
}
