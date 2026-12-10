import { allowed, audit, fail, list, ok, unitDetails, type DemoContext } from "@/lib/demo/store";
import type { Notification, Project, ProjectTimezone, Unit } from "@/lib/models";
import { demoOverdueComplaints } from "@/features/operations/demo";
import type { CurvePoint, DelayRanking, MapSite, MapUnit, PortfolioMetrics, PortfolioSummary, SaleCategory, WeeklySchedule } from "./models";
import { defaultWeeklySchedule } from "./models";
import { weeklyReportPdf } from "./weekly-pdf";

const schedules = new WeakMap<DemoContext["store"], Map<string, WeeklySchedule>>();
const dayMs = 86_400_000;
const weekMs = 7 * dayMs;
const timezones = new Set(["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"]);
const saleCategories: SaleCategory[] = ["cash", "kpr", "inhouse"];
const average = (values: number[]) => values.length ? Math.round(10 * values.reduce((sum, value) => sum + value, 0) / values.length) / 10 : 0;
const dateTime = (value?: string) => value ? Date.parse(value) : NaN;
const dateOnly = (value: number) => new Date(value).toISOString().slice(0, 10);
const todayFor = (timezone: string) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone: timezone,
  }).formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return Date.parse(`${parts.year}-${parts.month}-${parts.day}`);
};

function canReadNotification(ctx: DemoContext, notification: Notification) {
  if (notification.userId && notification.userId !== ctx.user.id) return false;
  if (notification.projectId && !allowed(ctx, notification.projectId)) return false;
  if (!notification.unitId) {
    return notification.userId === ctx.user.id || !["buyer", "field_supervisor"].includes(ctx.user.role);
  }
  const unit = ctx.store.units.find((entry) => entry.id === notification.unitId);
  if (!unit || !allowed(ctx, unit.projectId)) return false;
  if (ctx.user.role === "buyer") return unit.buyerIds?.includes(ctx.user.id) ?? false;
  if (ctx.user.role === "field_supervisor") return unit.supervisorId === ctx.user.id;
  return true;
}

function notifications(ctx: DemoContext) {
  const [, operation] = ctx.path;
  const escalations = ["admin", "pm", "owner"].includes(ctx.user.role)
    ? demoOverdueComplaints(ctx.store).flatMap<Notification>((ticket) => {
      const unit = ctx.store.units.find(({ id }) => id === ticket.unitId);
      if (!unit) return [];
      return [{
        id: `sla-${ticket.id}`, title: `Komplain ${ticket.ticketCode} melewati SLA`, body: ticket.title,
        category: "ticket_sla", severity: "critical", read: false,
        createdAt: new Date(dateTime(ticket.targetDate) + dayMs).toISOString(),
        projectId: unit.projectId, unitId: unit.id,
      }];
    }) : [];
  const visible = [...ctx.store.notifications, ...escalations].filter((notification) => canReadNotification(ctx, notification));
  if (ctx.method === "POST" && operation === "read-all" && ctx.path.length === 2) {
    const read = ctx.store.notificationReads.get(ctx.user.id) ?? new Set<string>();
    visible.forEach(({ id }) => read.add(id));
    ctx.store.notificationReads.set(ctx.user.id, read);
    return ok(null, "Semua notifikasi ditandai telah dibaca.");
  }
  if (ctx.method !== "GET" || ctx.path.length !== 1) return undefined;
  const projectId = ctx.query.get("projectId");
  const read = ctx.store.notificationReads.get(ctx.user.id);
  return list(ctx, visible.filter((row) => !projectId || row.projectId === projectId)
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt))
    .map((row) => ({ ...row, read: !!read?.has(row.id) || (row.userId === ctx.user.id && row.read) })));
}

function metrics(units: Unit[]): Omit<PortfolioMetrics, "projectCount"> {
  return {
    totalUnits: units.length,
    averageProgress: average(units.map(({ overallProgress }) => overallProgress)),
    completedUnits: units.filter((unit) => unit.scheduleStatus === "completed").length,
    delayedUnits: units.filter((unit) => unit.scheduleStatus === "delayed").length,
  };
}

function portfolioSummary(projects: Project[], units: Unit[]): PortfolioSummary {
  return {
    ...metrics(units),
    projectCount: projects.length,
    projects: projects.map((project) => ({
      projectId: project.id, projectName: project.name, projectCode: project.code, address: project.address,
      timezone: project.timezone, ...metrics(units.filter(({ projectId }) => project.id === projectId)),
    })),
  };
}

function delayRanking(ctx: DemoContext, units: Unit[], limit: number): DelayRanking {
  const delayed = units.filter((unit) => unit.scheduleStatus === "delayed");
  const contractorUnits = Map.groupBy(delayed.filter((unit) => !!unit.contractorName), (unit) => unit.contractorName!);
  const contractors = Array.from(contractorUnits.entries(), ([name, entries]) => ({
    name, delayedUnits: entries.length, maxDelayDays: Math.max(...entries.map(({ delayDays }) => delayDays)),
    averageDeviation: average(entries.map((unit) => unit.plannedProgress - unit.overallProgress)),
  }));
  return {
    units: delayed.sort((first, second) => second.delayDays - first.delayDays ||
      (second.plannedProgress - second.overallProgress) - (first.plannedProgress - first.overallProgress))
      .slice(0, limit).map((unit) => {
        const details = unitDetails(ctx.store, unit);
        return {
          id: unit.id, code: unit.code, projectId: unit.projectId, projectName: details.projectName ?? "",
          clusterName: details.clusterName, blockName: details.blockName, contractorName: unit.contractorName,
          overallProgress: unit.overallProgress, plannedProgress: unit.plannedProgress, delayDays: unit.delayDays,
        };
      }),
    contractors: contractors.sort((first, second) => second.maxDelayDays - first.maxDelayDays ||
      second.averageDeviation - first.averageDeviation).slice(0, limit),
  };
}

function weeklyCurve(ctx: DemoContext, units: Unit[], timezone: string): CurvePoint[] {
  const stages = units.flatMap((unit) => unit.milestones);
  const startDates = stages.map((stage) => dateTime(stage.plannedStart)).filter(Number.isFinite);
  const endDates = stages.map((stage) => dateTime(stage.plannedEnd)).filter(Number.isFinite);
  if (!startDates.length || !endDates.length) return [];

  const today = todayFor(timezone);
  const monday = (date: number) => date - ((new Date(date).getUTCDay() + 6) % 7) * dayMs;
  const from = Math.max(monday(Math.min(...startDates)), monday(today) - 72 * weekMs);
  const to = Math.min(Math.max(today, ...endDates), today + 24 * weekMs);
  const updatesByUnit = Map.groupBy(ctx.store.approvals.filter((update) => update.approvalStatus === "approved"), (update) => update.unitId);
  const rows: CurvePoint[] = [];

  for (let week = from; week <= to; week += weekMs) {
    const weekEnd = week + 6 * dayMs;
    const cutoff = Math.min(today, weekEnd);
    const planned = [];
    const actual = [];

    for (const unit of units) {
      let plannedProgress = 0;
      let actualProgress = 0;
      const approved = updatesByUnit.get(unit.id) ?? [];

      for (const milestone of unit.milestones) {
        const start = dateTime(milestone.plannedStart);
        const end = dateTime(milestone.plannedEnd);
        if (Number.isFinite(start) && Number.isFinite(end) && weekEnd >= start) {
          const fraction = weekEnd >= end || end <= start ? 1 : (weekEnd - start) / (end - start);
          plannedProgress += fraction * milestone.weightPercent;
        }
        const actualEnd = dateTime(milestone.actualEnd);
        const latest = approved.filter((update) => update.milestoneId === milestone.id && dateTime(update.updateDate) <= cutoff)
          .sort((a, b) => b.updateDate.localeCompare(a.updateDate))[0];
        const actualStage = latest?.progressPercent ?? (actualEnd <= cutoff ? 100 : 0);
        actualProgress += actualStage * milestone.weightPercent / 100;
      }
      planned.push(plannedProgress);
      actual.push(cutoff === today ? unit.overallProgress : actualProgress);
    }
    rows.push({
      weekStart: dateOnly(week),
      plannedProgress: average(planned),
      actualProgress: week > today ? null : average(actual),
    });
  }
  return rows;
}

function projectHeatmap(projects: Project[], units: Unit[], includeUnits: boolean) {
  const sites = projects.flatMap<MapSite>((project) => project.latitude == null || project.longitude == null ? [] : [{
    id: project.id, name: project.name, latitude: project.latitude, longitude: project.longitude,
    ...metrics(units.filter(({ projectId }) => project.id === projectId)),
  }]);
  const mapUnits = (includeUnits ? units : []).flatMap<MapUnit>((unit) => {
    const latitude = unit.latitude ?? unit.coordinate?.latitude;
    const longitude = unit.longitude ?? unit.coordinate?.longitude;
    if (latitude == null || longitude == null) return [];
    return [{ id: unit.id, code: unit.code, projectId: unit.projectId, latitude, longitude,
      overallProgress: unit.overallProgress, scheduleStatus: unit.scheduleStatus }];
  });
  return { projects: sites, units: mapUnits };
}

async function reportSchedule(ctx: DemoContext) {
  const perUser = schedules.get(ctx.store) ?? new Map<string, WeeklySchedule>();
  if (ctx.method === "GET") return ok(perUser.get(ctx.user.id) ?? defaultWeeklySchedule);
  if (ctx.method !== "PUT") return undefined;

  const body = await ctx.json();
  if (typeof body.enabled !== "boolean" || typeof body.dayOfWeek !== "number"
    || !Number.isInteger(body.dayOfWeek) || body.dayOfWeek < 0 || body.dayOfWeek > 6
    || typeof body.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.time)
    || typeof body.timezone !== "string" || !timezones.has(body.timezone)
    || !Array.isArray(body.channels) || body.channels.some((channel) => channel !== "email" && channel !== "whatsapp")) {
    return fail("Jadwal pengiriman tidak valid.", 422);
  }
  const channels = [...new Set<"email" | "whatsapp">(body.channels)];
  if (body.enabled && !channels.length) return fail("Pilih minimal satu kanal pengiriman.", 422);
  if (body.enabled && channels.includes("whatsapp") && !ctx.user.phone) {
    return fail("Tambahkan nomor WhatsApp di profil.", 422);
  }

  const schedule: WeeklySchedule = {
    enabled: body.enabled, channels, dayOfWeek: body.dayOfWeek, time: body.time, timezone: body.timezone as ProjectTimezone,
  };
  perUser.set(ctx.user.id, schedule);
  schedules.set(ctx.store, perUser);
  audit(ctx, "Memperbarui jadwal laporan", "weekly_report_schedule", ctx.user.id);
  return ok(schedule, "Jadwal laporan mingguan disimpan.");
}

export async function handleOwner(ctx: DemoContext) {
  const [domain, resource, id] = ctx.path;
  if (domain === "notifications") return notifications(ctx);
  if (domain !== "owner") return undefined;
  if (ctx.user.role !== "owner") return fail("Dashboard eksekutif khusus untuk Owner.", 403);
  if (resource === "weekly-report" && id === "schedule" && ctx.path.length === 3) return reportSchedule(ctx);
  if (ctx.method !== "GET") return undefined;

  const projectId = resource === "s-curve" ? id : ctx.query.get("projectId");
  if (projectId && !allowed(ctx, projectId)) return fail("Anda tidak memiliki akses ke proyek ini.", 403);
  const projects = ctx.store.projects.filter((project) => allowed(ctx, project.id) && (!projectId || project.id === projectId));
  if (projectId && !projects.length) return fail("Proyek tidak ditemukan.", 404);
  const units = ctx.store.units.filter((unit) => allowed(ctx, unit.projectId) && (!projectId || unit.projectId === projectId));

  if (resource === "s-curve" && id && ctx.path.length === 3 && projects[0]) {
    return list(ctx, weeklyCurve(ctx, units, projects[0].timezone));
  }
  if (ctx.path.length !== 2) return undefined;

  if (resource === "portfolio-summary") return ok(portfolioSummary(projects, units));
  if (resource === "delayed-units") {
    const requested = Number(ctx.query.get("limit"));
    const limit = Number.isSafeInteger(requested) && requested > 0 ? Math.min(100, requested) : 10;
    return ok(delayRanking(ctx, units, limit));
  }
  if (resource === "heatmap") return ok(projectHeatmap(projects, units, Boolean(projectId)));
  if (resource === "sales-progress") {
    const sales = saleCategories.flatMap((paymentType) => {
      const sold = units.filter((unit) => unit.saleType === paymentType);
      return sold.length ? [{
        paymentType, soldUnits: sold.length, averageProgress: average(sold.map(({ overallProgress }) => overallProgress)),
        completedUnits: sold.filter((unit) => unit.scheduleStatus === "completed").length,
      }] : [];
    });
    return list(ctx, sales);
  }
  if (resource === "weekly-report") {
    const timezone = (projectId && projects[0]?.timezone) || schedules.get(ctx.store)?.get(ctx.user.id)?.timezone || "Asia/Jakarta";
    return weeklyReportPdf(portfolioSummary(projects, units), delayRanking(ctx, units, 10), timezone);
  }
  return undefined;
}
