import { allowed, fail, list, ok, unitDetails, type DemoContext } from "./store";
import type { Unit } from "@/lib/models";

function canSeeUnit(ctx: DemoContext, unit: Unit) {
  if (!allowed(ctx, unit.projectId)) return false;
  if (ctx.user.role === "buyer") return Boolean(unit.buyerIds?.includes(ctx.user.id));
  if (ctx.user.role === "field_supervisor") return unit.supervisorId === ctx.user.id;
  return true;
}

function inDateRange(value: string | undefined, from: string | null, to: string | null) {
  const date = value?.slice(0, 10);
  return (!from && !to) || Boolean(date && (!from || date >= from) && (!to || date <= to));
}

export function handleCore(ctx: DemoContext): Response | undefined {
  const { method, path, query, store, user } = ctx;
  const [resource, id, action] = path;
  const projectId = query.get("projectId");
  if (projectId && !allowed(ctx, projectId)) return fail("Akun tidak memiliki akses ke proyek ini.", 403);
  if (resource === "users" && id === "me" && method === "GET") return ok(user);
  if (method !== "GET") return;
  if (resource === "projects" && path.length <= 2) {
    if (id && !allowed(ctx, id)) return fail("Akun tidak memiliki akses ke proyek ini.", 403);
    const projects = store.projects.filter((project) => allowed(ctx, project.id)).map((project) => ({
      ...project, totalUnits: store.units.filter((unit) => unit.projectId === project.id && canSeeUnit(ctx, unit)).length,
    }));
    if (id) {
      const project = projects.find((entry) => entry.id === id);
      return project ? ok(project) : fail("Proyek tidak ditemukan.", 404);
    }
    return list(ctx, projects);
  }
  if ((resource === "clusters" || resource === "unit-types") && !id) {
    const entries = resource === "clusters" ? store.clusters : store.unitTypes;
    return list(ctx, entries.filter((entry) => allowed(ctx, entry.projectId) && (!projectId || projectId === entry.projectId)));
  }
  if (resource === "units" && path.length <= 3) {
    if (id) {
      const unit = store.units.find((entry) => entry.id === id);
      if (!unit) return fail("Unit tidak ditemukan.", 404);
      if (!canSeeUnit(ctx, unit)) return fail("Akun tidak memiliki akses ke unit ini.", 403);
      if (action === "history") {
        if (!["admin", "pm", "owner"].includes(user.role)) return fail("Riwayat unit dibatasi untuk peran Anda.", 403);
        return list(ctx, store.audit.filter((entry) => entry.entityId === unit.id));
      }
      if (!action) return ok(unitDetails(store, unit));
      return;
    }
    const clusterId = query.get("clusterId") ?? query.get("clusterBlockId");
    const status = query.get("scheduleStatus") ?? query.get("status");
    const contractor = query.get("contractorName") ?? query.get("contractor");
    const supervisor = query.get("supervisorId") ?? query.get("supervisor");
    const supervisorName = query.get("supervisorName")?.trim().toLocaleLowerCase("id");
    const contractorName = contractor?.trim().toLocaleLowerCase("id");
    const from = query.get("dateFrom") ?? query.get("startDate") ?? query.get("from");
    const to = query.get("dateTo") ?? query.get("endDate") ?? query.get("to");
    return list(ctx, store.units.filter((unit) =>
      canSeeUnit(ctx, unit) && (!projectId || unit.projectId === projectId) &&
      (!clusterId || unit.clusterId === clusterId) && (!status || unit.scheduleStatus === status) &&
      (!contractorName || unit.contractorName?.toLocaleLowerCase("id").includes(contractorName)) &&
      (!supervisor || unit.supervisorId === supervisor) && inDateRange(unit.estimatedHandover, from, to))
      .map((unit) => unitDetails(store, unit))
      .filter((unit) => !supervisorName || unit.supervisorName?.toLocaleLowerCase("id").includes(supervisorName)));
  }
  if (resource === "users" && !id) {
    if (user.role !== "admin") return fail("Daftar pengguna hanya tersedia untuk Admin.", 403);
    const role = query.get("role");
    return list(ctx, store.users.filter((entry) =>
      (user.projectIds.includes("*") || entry.projectIds.some((id) => allowed(ctx, id))) &&
      (!role || entry.role === role) && (!projectId || entry.projectIds.includes("*") || entry.projectIds.includes(projectId))));
  }
  if (resource === "audit-logs" && !id) {
    if (user.role !== "admin") return fail("Log audit hanya tersedia untuk Admin.", 403);
    const actor = query.get("actorId");
    const entity = query.get("entityName") ?? query.get("entity");
    const from = query.get("dateFrom") ?? query.get("startDate") ?? query.get("from");
    const to = query.get("dateTo") ?? query.get("endDate") ?? query.get("to");
    return list(ctx, store.audit.filter((entry) =>
      (entry.projectId ? allowed(ctx, entry.projectId) : user.projectIds.includes("*")) &&
      (!projectId || projectId === entry.projectId) && (!actor || actor === entry.actorId) &&
      (!entity || entity === entry.entityName) && inDateRange(entry.createdAt, from, to)));
  }
  if (resource === "media" && !id) {
    const unitId = query.get("unitId");
    const updateId = query.get("progressUpdateId");
    const unitSet = new Set(store.units.filter((unit) => canSeeUnit(ctx, unit) && (!projectId || unit.projectId === projectId))
      .map((unit) => unit.id));
    if (unitId && !unitSet.has(unitId)) return fail("Akun tidak memiliki akses ke media unit ini.", 403);
    return list(ctx, store.media.filter((media) => unitSet.has(media.unitId) && (!unitId || media.unitId === unitId) &&
      (!updateId || media.progressUpdateId === updateId) &&
      (["admin", "pm", "field_supervisor"].includes(user.role) || media.approvalStatus === "approved")));
  }
}
