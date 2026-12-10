import type { DemoContext } from "@/lib/demo/store";
import { allowed, audit } from "@/lib/demo/store";
import type { Project, ProjectTimezone, Unit } from "@/lib/models";
import { defaultMilestones, type Template } from "./model";

export type Payload = Record<string, unknown>;

export class ValidationError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export function string(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function required(data: Payload, key: string, label: string, max = 160) {
  const result = string(data[key]);
  if (!result || result.length > max) throw new ValidationError(`${label} wajib diisi (maksimal ${max} karakter).`);
  return result;
}

export function date(value: unknown, label: string) {
  const result = string(value);
  const parsed = new Date(result);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== result) {
    throw new ValidationError(`${label} harus berupa tanggal yang valid.`);
  }
  return result;
}

export function number(value: unknown, min: number, max: number, label: string) {
  const parsed = typeof value === "number" ? value : string(value) ? Number(string(value)) : NaN;
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) throw new ValidationError(`${label} harus antara ${min} dan ${max}.`);
  return parsed;
}

export function stringArray(value: unknown, label: string, max = 100): string[] {
  if (!Array.isArray(value) || value.length > max || value.some((item) => typeof item !== "string" || !item.trim())) {
    throw new ValidationError(`${label} tidak valid.`);
  }
  return [...new Set(value.map((item: string) => item.trim()))];
}

export function same(first: string, second: string) {
  return first.localeCompare(second, "id", { sensitivity: "accent" }) === 0;
}

export function scopedProject(ctx: DemoContext, id: string) {
  if (!allowed(ctx, id)) throw new ValidationError("Anda tidak memiliki akses ke proyek ini.", 403);
  const project = ctx.store.projects.find((entry) => entry.id === id);
  if (!project) throw new ValidationError("Proyek tidak ditemukan.", 404);
  return project;
}

export function coordinates(data: Payload, mandatory: boolean): Pick<Project, "latitude" | "longitude"> {
  const hasCoordinates = [data.latitude, data.longitude].some((value) => typeof value === "number" || Boolean(string(value)));
  if (!mandatory && !hasCoordinates) return { latitude: null, longitude: null };
  return {
    latitude: number(data.latitude, -90, 90, "Lintang"),
    longitude: number(data.longitude, -180, 180, "Bujur"),
  };
}

export function unitInput(ctx: DemoContext, data: Payload, prior?: Unit) {
  const projectId = required(data, "projectId", "Proyek");
  const project = scopedProject(ctx, projectId);
  const code = required(data, "code", "Kode unit", 30);
  const clusterId = required(data, "clusterId", "Cluster/blok");
  const unitTypeId = required(data, "unitTypeId", "Tipe unit");
  if (prior && prior.projectId !== projectId) throw new ValidationError("Proyek unit yang sudah terdaftar tidak dapat dipindahkan.");
  if (!ctx.store.clusters.some((cluster) => cluster.id === clusterId && cluster.projectId === projectId)) {
    throw new ValidationError("Cluster/blok tidak terdaftar di proyek ini.");
  }
  if (!ctx.store.unitTypes.some((type) => type.id === unitTypeId && type.projectId === projectId)) {
    throw new ValidationError("Tipe unit tidak terdaftar di proyek ini.");
  }
  if (ctx.store.units.some((unit) => unit.id !== prior?.id && unit.projectId === projectId && same(unit.code, code))) {
    throw new ValidationError("Kode unit sudah terdaftar di proyek ini.", 409);
  }
  return {
    projectId, clusterId, unitTypeId, code, timezone: project.timezone,
    estimatedHandover: string(data.estimatedHandover) ? date(data.estimatedHandover, "Rencana serah terima") : undefined,
    ...coordinates(data, false),
  };
}

export function newUnit(id: string, input: ReturnType<typeof unitInput>, template: Template | undefined): Unit {
  const items = template?.items ?? defaultMilestones;
  return {
    id, ...input, overallProgress: 0, plannedProgress: 0, scheduleStatus: "not_started", delayDays: 0,
    currentStageName: items[0].name, lastUpdatedAt: new Date().toISOString(),
    milestones: items.map((item, index) => ({
      id: `${id}-stage-${index + 1}`, order: index + 1, name: item.name, weightPercent: item.weightPercent,
      progressPercent: 0, status: "pending", approvalStatus: "approved", plannedStart: "", plannedEnd: "",
      subItems: item.checklist.map((title, checklistIndex) => ({
        id: `${id}-check-${index + 1}-${checklistIndex + 1}`, title, completed: false,
      })),
    })),
    buyerIds: [], saleType: "available",
  };
}

export function track(ctx: DemoContext, action: string, entity: string, entityId: string, projectId?: string, before?: unknown, after?: unknown) {
  audit(ctx, action, entity, entityId, projectId);
  if (before !== undefined) ctx.store.audit[0].before = structuredClone(before);
  if (after !== undefined) ctx.store.audit[0].after = structuredClone(after);
}

const day = 86_400_000;

export function updateSchedule(unit: Unit, timezone: ProjectTimezone): Unit {
  const parts = new Intl.DateTimeFormat("en", { year: "numeric", month: "numeric", day: "numeric", timeZone: timezone }).formatToParts(new Date());
  const numericPart = (part: string) => Number(parts.find(({ type }) => type === part)?.value);
  const today = Date.UTC(numericPart("year"), numericPart("month") - 1, numericPart("day"));
  let planned = 0;
  let overdue = 0;
  for (const milestone of unit.milestones) {
    if (!milestone.plannedStart || !milestone.plannedEnd) continue;
    const start = Date.parse(milestone.plannedStart);
    const end = Date.parse(milestone.plannedEnd);
    const fraction = Math.min(1, Math.max(0, (today - start + day) / (end - start + day)));
    planned += milestone.weightPercent * fraction;
    if (milestone.progressPercent < 100 && today > end) overdue = Math.max(overdue, (today - end) / day);
  }
  const plannedProgress = Math.round(planned * 100) / 100;
  const delayed = plannedProgress - unit.overallProgress > 10 || overdue > 0;
  return {
    ...unit, plannedProgress, delayDays: delayed ? Math.max(1, overdue) : 0,
    scheduleStatus: unit.overallProgress >= 100 ? "completed" : delayed ? "delayed" : unit.overallProgress === 0 ? "not_started" : "on_track",
  };
}
