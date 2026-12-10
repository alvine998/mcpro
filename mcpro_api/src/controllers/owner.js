const { db, models: m } = require("../models");
const {
  Op,
  ensure,
  page,
  list,
  send,
  dayAdd,
  match,
  order,
  range,
} = require("../services/http");
const { audit } = require("../services/access");
const {
  metrics,
  portfolio,
  weeklyPdf,
  fileResponse,
  progressPdf,
  progressExcel,
} = require("../services/reports");
const { channels } = require("../services/delivery");
const {
  getPortfolioData,
  rankDelayedUnits,
  buildProgressCurve,
} = require("../services/portfolio");
const dto = require("../services/dto");

const defaultSchedule = {
  enabled: false,
  dayOfWeek: 1,
  time: "08:00",
  timezone: "Asia/Jakarta",
  channels: ["email"],
};

const scheduleDto = (row) =>
  row
    ? {
        enabled: row.enabled,
        dayOfWeek: row.day_of_week,
        time: row.report_time,
        timezone: row.timezone,
        channels: row.channels,
      }
    : defaultSchedule;

async function getPortfolioSummary(req, res) {
  const { projects, units } = await getPortfolioData(req);
  return send(res, portfolio(projects, units));
}

async function getDelayedUnits(req, res) {
  const { units } = await getPortfolioData(req);
  const result = units.filter(
    (row) =>
      !req.queryInput.blockName ||
      row.cluster.block_name === req.queryInput.blockName,
  );
  return send(res, rankDelayedUnits(result, req.queryInput.limit));
}

async function getSCurve(req, res) {
  const project = await m.projects.findByPk(req.params.projectId);
  ensure(project, 404, "Proyek tidak ditemukan.");
  const values = await buildProgressCurve(project, req.queryInput);
  const { offset, limit } = page(req.queryInput);
  return list(
    res,
    values.slice(offset, offset + limit),
    values.length,
    req.queryInput,
  );
}

async function getHeatmap(req, res) {
  const { projects, units } = await getPortfolioData(req);
  const summary = portfolio(projects, units);
  return send(res, {
    projects: projects
      .filter((row) => row.latitude !== null && row.longitude !== null)
      .map((row) => ({
        ...dto.project(row),
        ...summary.projects.find((project) => project.projectId === row.id),
      })),
    units: units
      .filter((row) => row.latitude !== null && row.longitude !== null)
      .map((row) => ({
        id: row.id,
        code: row.code,
        projectId: row.project_id,
        clusterId: row.cluster_block_id,
        latitude: row.latitude,
        longitude: row.longitude,
        overallProgress: row.overall_progress,
        scheduleStatus: row.schedule_status,
        siteplanSvgRef: row.cluster.siteplan_svg_ref,
      })),
  });
}

async function getSalesProgress(req, res) {
  const { units } = await getPortfolioData(req);
  const groups = Map.groupBy(
    units.filter((unit) => unit.sale_type !== "available"),
    (unit) => unit.sale_type,
  );
  const rows = Array.from(groups, ([paymentType, group]) => {
    const data = metrics(group);
    return {
      paymentType,
      soldUnits: data.totalUnits,
      averageProgress: data.averageProgress,
      completedUnits: data.completedUnits,
    };
  });
  const { limit, offset } = page(req.queryInput);
  return list(
    res,
    rows.slice(offset, offset + limit),
    rows.length,
    req.queryInput,
  );
}

async function downloadWeeklyReport(req, res) {
  const { projectId } = req.queryInput;
  const project = projectId ? await m.projects.findByPk(projectId) : null;
  ensure(!projectId || project, 404, "Proyek tidak ditemukan.");
  const setting = await m.weekly_schedules.findOne({
    where: { user_id: req.actor.id },
  });
  return fileResponse(
    res,
    await weeklyPdf(projectId, project?.timezone || setting?.timezone),
    "application/pdf",
    "midland-weekly.pdf",
  );
}

async function getWeeklySchedule(req, res) {
  return send(
    res,
    scheduleDto(
      await m.weekly_schedules.findOne({ where: { user_id: req.actor.id } }),
    ),
  );
}

async function updateWeeklySchedule(req, res) {
  const value = req.input;
  const active = [...new Set(value.channels)];
  if (value.enabled) {
    ensure(
      active.length && active.every((channel) => channels().includes(channel)),
      422,
      "Pilih kanal laporan yang tersedia.",
    );
    if (active.includes("whatsapp"))
      ensure(
        req.actor.phone && req.actor.wa_notif && req.actor.consent_at,
        422,
        "Aktifkan WhatsApp dan persetujuan pada profil.",
      );
  }
  await db.transaction(async (transaction) => {
    await m.users.findByPk(req.actor.id, { lock: true, transaction });
    const previous = await m.weekly_schedules.findOne({
      where: { user_id: req.actor.id },
      transaction,
    });
    const [row] = await m.weekly_schedules.upsert(
      {
        user_id: req.actor.id,
        enabled: value.enabled,
        day_of_week: value.dayOfWeek,
        report_time: value.time,
        timezone: value.timezone,
        channels: active,
      },
      { transaction },
    );
    await audit(
      req,
      "update",
      "weekly_schedule",
      { id: previous?.id || row.id },
      transaction,
      scheduleDto(previous),
      { ...value, channels: active },
    );
  });
  return send(res, { ...value, channels: active });
}

async function exportProgressReport(req, res) {
  const { units } = await getPortfolioData(req);
  if (req.queryInput.format === "excel")
    return fileResponse(
      res,
      await progressExcel(units),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "midland-progress.xlsx",
    );
  return fileResponse(
    res,
    await progressPdf(units),
    "application/pdf",
    "midland-progress.pdf",
  );
}

async function listAuditLogs(req, res) {
  const query = req.queryInput;
  const from = query.from || query.dateFrom;
  const to = query.to || query.dateTo;
  if (from && to) range(from, to);
  const result = await m.audit_logs.findAndCountAll({
    where: {
      ...(query.actorId && { actor_id: query.actorId }),
      ...(query.projectId && { project_id: query.projectId }),
      ...(query.entityName && { entity_name: query.entityName }),
      ...((from || to) && {
        created_at: {
          ...(from && { [Op.gte]: new Date(from + "T00:00:00+07:00") }),
          ...(to && { [Op.lt]: new Date(dayAdd(to, 1) + "T00:00:00+07:00") }),
        },
      }),
      ...match(query, ["action", "entity_name", "entity_id"]),
    },
    include: [{ association: "actor", attributes: ["id", "name"] }],
    ...page(query),
    order: order(
      query,
      { createdAt: "created_at", entityName: "entity_name" },
      [
        ["created_at", "DESC"],
        ["id", "DESC"],
      ],
    ),
  });
  return list(res, result.rows, result.count, query, dto.auditEntry);
}

module.exports = {
  getPortfolioSummary,
  getDelayedUnits,
  getSCurve,
  getHeatmap,
  getSalesProgress,
  downloadWeeklyReport,
  getWeeklySchedule,
  updateWeeklySchedule,
  exportProgressReport,
  listAuditLogs,
};
