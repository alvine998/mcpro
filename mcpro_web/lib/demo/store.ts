import { randomUUID } from "node:crypto";
import { inProjectScope, roleNames } from "@/lib/access";
import type {
  Approval, AuditLog, Cluster, Envelope, Media, Milestone, Notification, Profile,
  Project, ScheduleStatus, Unit, UnitType,
} from "@/lib/models";

const projectSeeds: Project[] = [
  { id: "midland-park", code: "MDP", name: "Midland Park Residence", address: "Tangerang Selatan, Banten", latitude: -6.2927, longitude: 106.7235, timezone: "Asia/Jakarta" },
  { id: "midland-hills", code: "MDH", name: "Midland Hills", address: "Bogor, Jawa Barat", latitude: -6.577, longitude: 106.801, timezone: "Asia/Jakarta" },
  { id: "midland-grove", code: "MDG", name: "Midland Grove", address: "Bekasi, Jawa Barat", latitude: -6.286, longitude: 106.982, timezone: "Asia/Jakarta" },
];

const people: Array<[Profile["role"], string, string[]]> = [
  ["admin", "Andini Pratama", ["*"]], ["pm", "Aditya Pranoto", ["midland-park", "midland-hills"]],
  ["marketing", "Nadia Putri", ["midland-park"]], ["finance", "Rizky Wijaya", ["midland-park", "midland-grove"]],
  ["owner", "Arman Santoso", ["*"]], ["field_supervisor", "Raka Firmansyah", ["midland-park", "midland-hills"]],
  ["buyer", "Dewi Anggraini", ["midland-park"]], ["buyer", "Fajar Wibowo", ["midland-park", "midland-hills"]],
];

export const demoAccounts: Profile[] = people.map(([role, name, projectIds], index) => ({
  id: `user-${index + 1}`, name, email: `${role}${index === 7 ? "2" : ""}@midland.demo`, role,
  roleLabel: roleNames[role], projectIds, phone: `08120000000${index + 1}`, active: true,
}));

const stageSeeds: Array<[string, number, string]> = [
  ["Persiapan & Pematangan Lahan", 5, "Pembersihan dan pengukuran lahan"],
  ["Pondasi & Sloof", 15, "Pengecoran fondasi dan sloof"],
  ["Struktur Utama", 20, "Pengecoran kolom, balok dan pelat"],
  ["Dinding & Atap", 20, "Pemasangan pasangan dinding dan penutup atap"],
  ["Instalasi MEP", 15, "Instalasi listrik dan pipa"],
  ["Finishing Interior & Eksterior", 20, "Pemasangan lantai dan pengecatan"],
  ["Pemeriksaan & Serah Terima", 5, "Pemeriksaan akhir sebelum serah terima"],
];

export function demoDate(addDays = 0) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + addDays);
  return date.toISOString().slice(0, 10);
}

export function demoMilestones(unitId: string, progress = 0): Milestone[] {
  let remaining = progress;
  return stageSeeds.map(([name, weightPercent, title], index) => {
    const stageProgress = Math.round(Math.min(weightPercent, Math.max(0, remaining)) * 100 / weightPercent);
    remaining -= weightPercent;
    return {
      id: `${unitId}-stage-${index + 1}`, name, weightPercent, order: index + 1, progressPercent: stageProgress,
      status: stageProgress === 100 ? "completed" : stageProgress ? "in_progress" : "pending", approvalStatus: "approved",
      plannedStart: demoDate(-70 + index * 14), plannedEnd: demoDate(-57 + index * 14),
      actualEnd: stageProgress === 100 ? demoDate(-56 + index * 9) : undefined,
      subItems: [{ id: `${unitId}-check-${index + 1}`, title, completed: stageProgress === 100 }],
    };
  });
}

const progressSeeds = [[72, 54, 35, 100, 0, 91, 100, 60], [43, 59, 65, 100, 0, 36], [80, 100, 26, 68, 0, 100]];
const contractors = ["PT Adhi Konstruksi", "PT Karya Bangun Utama", "PT Nusa Cipta"];
const projectUnitsCount = progressSeeds.map((entries) => entries.length);
const clusterSeeds: Cluster[] = projectSeeds.flatMap((project) => ["A", "B"].map((blockName, index) => ({
  id: `${project.id}-${blockName.toLowerCase()}`, projectId: project.id, clusterName: index === 0 ? "Akasia" : "Cendana", blockName,
})));
const typeSeeds: UnitType[] = projectSeeds.flatMap((project) => [60, 72].map((size) => ({
  id: `${project.id}-tipe-${size}`, projectId: project.id, name: `Tipe ${size}`, buildingAreaM2: size,
  landAreaM2: size === 60 ? 90 : 108, specs: "Dua lantai · 3 kamar tidur · 2 kamar mandi",
})));
const units: Unit[] = projectSeeds.flatMap((project, projectIndex) =>
  progressSeeds[projectIndex].map((overallProgress, index) => {
    const block = index < Math.ceil(projectUnitsCount[projectIndex] / 2) ? "A" : "B";
    const number = String(index % Math.ceil(projectUnitsCount[projectIndex] / 2) + 1).padStart(2, "0");
    const id = `${project.id}-${block.toLowerCase()}${number}`;
    const plannedProgress = overallProgress === 100 ? 100
      : Math.min(100, overallProgress + ([1, 2, 5].includes(index) ? 13 + projectIndex * 2 : 4));
    const scheduleStatus: ScheduleStatus = overallProgress >= 100 ? "completed" : overallProgress === 0 ? "not_started"
      : plannedProgress - overallProgress > 10 ? "delayed" : "on_track";
    const milestones = demoMilestones(id, overallProgress);
    return {
      id, projectId: project.id, clusterId: `${project.id}-${block.toLowerCase()}`,
      unitTypeId: `${project.id}-tipe-${index % 2 === 0 ? 60 : 72}`, code: `${block}-${number}`,
      overallProgress, plannedProgress, scheduleStatus, delayDays: scheduleStatus === "delayed" ? 4 + index * 2 + projectIndex : 0,
      supervisorId: "user-6", contractorName: contractors[index % contractors.length],
      buyerIds: projectIndex === 0 && index < 2 ? ["user-7"] : projectIndex === 0 && index === 2 ? ["user-8"] : [],
      currentStageName: milestones.find((stage) => stage.progressPercent < 100)?.name ?? milestones.at(-1)?.name,
      estimatedHandover: demoDate(scheduleStatus === "delayed" ? 21 - index * 5 : 46 + index * 4),
      lastUpdatedAt: new Date().toISOString(), heroImageUrl: "/construction.webp",
      latitude: (project.latitude ?? 0) + index * 0.00021,
      longitude: (project.longitude ?? 0) + index % 3 * 0.00024,
      milestones, saleType: (["cash", "kpr", "inhouse", "available"] as const)[index % 4],
    };
  }),
);
const pending: Approval[] = units.filter((unit) => unit.scheduleStatus === "delayed").slice(0, 3).map((unit, index) => {
  const stage = unit.milestones.find((milestone) => milestone.status === "in_progress") ?? unit.milestones[3];
  return { id: `approval-${index + 1}`, unitId: unit.id, projectId: unit.projectId, unitCode: unit.code,
    milestoneId: stage.id, milestoneName: stage.name, submittedBy: "Raka Firmansyah",
    progressPercent: Math.min(100, stage.progressPercent + 15), previousProgress: stage.progressPercent,
    updateDate: demoDate(-index), notes: "Pekerjaan sesuai checklist. Dokumentasi diambil dari area depan unit.",
    approvalStatus: "pending_pm", subItemIdsCompleted: stage.subItems.map(({ id }) => id) };
});

function seedMedia(unit: Unit, index: number, approval?: Approval): Media {
  return {
    id: approval ? `media-${approval.id}` : `media-approved-${index + 1}`, unitId: unit.id, unitCode: unit.code,
    milestoneId: approval?.milestoneId ?? unit.milestones[1].id, milestoneName: approval?.milestoneName ?? unit.milestones[1].name,
    progressUpdateId: approval?.id, mediaType: "photo", imageUrl: "/construction.webp",
    caption: approval ? "Dokumentasi terbaru dari tim lapangan" : "Dokumentasi progres di lokasi proyek",
    takenAt: `${demoDate(-index)}T03:30:00.000Z`, takenBy: "Raka Firmansyah",
    coordinate: { latitude: unit.latitude ?? 0, longitude: unit.longitude ?? 0, addressLabel: "Area konstruksi proyek" },
    approvalStatus: approval?.approvalStatus ?? "approved",
  };
}

export interface DemoStore {
  projects: Project[];
  clusters: Cluster[];
  unitTypes: UnitType[];
  units: Unit[];
  users: Profile[];
  audit: AuditLog[];
  media: Media[];
  approvals: Approval[];
  notifications: Notification[];
  sessions: Map<string, { userId: string; expiresAt: number }>;
  otp: Map<string, { email: string; expiresAt: number; attempts: number; requestedAt: number }>;
  notificationReads: Map<string, Set<string>>;
}

function createStore(): DemoStore {
  const delayed = units.filter((unit) => unit.scheduleStatus === "delayed");
  return {
    projects: structuredClone(projectSeeds), clusters: structuredClone(clusterSeeds), unitTypes: structuredClone(typeSeeds),
    units: structuredClone(units), users: structuredClone(demoAccounts), approvals: structuredClone(pending),
    audit: [{ id: "audit-1", actorId: "user-1", actorName: "Andini Pratama", action: "Membuat unit",
      entityName: "unit", entityId: units[0].id, projectId: projectSeeds[0].id, createdAt: `${demoDate(-5)}T03:30:00.000Z` }],
    media: [...units.filter((unit) => unit.overallProgress > 0).map((unit, index) => seedMedia(unit, index % 5)),
      ...pending.map((approval) => seedMedia(units.find(({ id }) => id === approval.unitId)!, 0, approval))],
    notifications: delayed.slice(0, 4).map((unit, index) => ({
      id: `notification-${index + 1}`, title: `Unit ${unit.code} melewati target baseline`,
      body: `Deviasi ${unit.plannedProgress - unit.overallProgress} poin dari rencana pada ${projectSeeds.find(({ id }) => id === unit.projectId)?.name}.`,
      category: "delay", severity: index === 1 ? "critical" : "warning", createdAt: `${demoDate(-index)}T04:10:00.000Z`,
      read: false, projectId: unit.projectId, unitId: unit.id,
    })),
    sessions: new Map(), otp: new Map(), notificationReads: new Map(),
  };
}

const shared = globalThis as typeof globalThis & { mcproDemoStore?: DemoStore };
export function getDemoStore(): DemoStore {
  return shared.mcproDemoStore ??= createStore();
}

export interface DemoContext {
  method: string;
  path: string[];
  query: URLSearchParams;
  user: Profile;
  store: DemoStore;
  json: () => Promise<Record<string, unknown>>;
  form: () => Promise<FormData>;
}

export const allowed = (ctx: DemoContext, projectId: string) => inProjectScope(ctx.user, projectId);

export function ok<T>(data: T, message = "", status = 200) {
  return Response.json({ success: true, message, toastType: message ? "success" : "info", data } satisfies Envelope<T>, { status });
}

export function fail(message: string, status = 400) {
  return Response.json({ success: false, message, toastType: status >= 500 ? "error" : "warning", data: null } satisfies Envelope<null>, { status });
}

function positiveInteger(value: string | null, fallback: number) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 1 ? number : fallback;
}

export function list<T extends object>(ctx: DemoContext, rows: T[]) {
  const query = ctx.query;
  const term = query.get("search")?.trim().toLocaleLowerCase("id");
  const sortBy = query.get("sortBy");
  const sortFactor = query.get("sortOrder") === "desc" ? -1 : 1;
  let entries = term ? rows.filter((row) => Object.values(row).some((value: unknown) =>
    typeof value === "string" && value.toLocaleLowerCase("id").includes(term))) : [...rows];
  if (sortBy && entries.some((row) => Object.hasOwn(row, sortBy))) {
    const collator = new Intl.Collator("id", { numeric: true, sensitivity: "base" });
    entries = entries.sort((a, b) => {
      const first = (a as Record<string, unknown>)[sortBy];
      const second = (b as Record<string, unknown>)[sortBy];
      return sortFactor * (typeof first === "number" && typeof second === "number"
        ? first - second : collator.compare(String(first ?? ""), String(second ?? "")));
    });
  }
  const limit = Math.min(100, positiveInteger(query.get("limit") ?? query.get("pageSize"), 25));
  const totalPages = Math.max(1, Math.ceil(entries.length / limit));
  const page = Math.min(totalPages, positiveInteger(query.get("page"), 1));
  return Response.json({
    success: true, message: "", toastType: "info", data: entries.slice((page - 1) * limit, page * limit),
    pagination: { page, totalPages, limit, total: entries.length },
  } satisfies Envelope<T[]>);
}

export function audit(ctx: DemoContext, action: string, entityName: string, entityId: string, projectId?: string,
  change?: { before?: unknown; after?: unknown }) {
  ctx.store.audit.unshift({ id: randomUUID(), actorId: ctx.user.id, actorName: ctx.user.name,
    action, entityName, entityId, projectId, ...change, createdAt: new Date().toISOString() });
}

export function unitDetails(store: DemoStore, unit: Unit): Unit {
  const project = store.projects.find(({ id }) => id === unit.projectId);
  const cluster = store.clusters.find(({ id }) => id === unit.clusterId);
  const type = store.unitTypes.find(({ id }) => id === unit.unitTypeId);
  return {
    ...unit,
    projectName: project?.name, clusterName: cluster?.clusterName, blockName: cluster?.blockName,
    unitType: type?.name, landAreaM2: type?.landAreaM2, buildingAreaM2: type?.buildingAreaM2,
    timezone: project?.timezone ?? unit.timezone,
    supervisorName: store.users.find(({ id }) => id === unit.supervisorId)?.name ?? unit.supervisorName,
    buyerName: store.users.filter(({ id }) => unit.buyerIds?.includes(id)).map(({ name }) => name).join(", ") || unit.buyerName,
    coordinate: unit.latitude != null && unit.longitude != null
      ? { latitude: unit.latitude, longitude: unit.longitude, addressLabel: project?.address } : unit.coordinate,
  };
}
