const { db, models: m } = require("../models");
const {
  Op,
  page,
  list,
  send,
  ensure,
  today,
  range,
  match,
  order,
} = require("../services/http");
const {
  audit,
  findUnit,
  unitJoin,
  unitQueryFilter,
} = require("../services/access");
const { mime, stored, withFile } = require("../services/uploads");
const { digest } = require("../services/crypto");
const { syncReport, syncDefect } = require("../services/field");
const storage = require("../config/storage");
const dto = require("../services/dto");

const reportInclude = [
  "project",
  "cluster",
  { association: "submitter", attributes: ["id", "name"] },
];

const defectInclude = (req) =>
  unitJoin(req, unitQueryFilter(req.queryInput), ["project"]);

function reportDto(row) {
  return {
    id: row.id,
    projectId: row.project_id,
    projectName: row.project.name,
    clusterId: row.cluster_id,
    clusterName: row.cluster.cluster_name,
    reportDate: row.report_date,
    weather: row.weather,
    workerCount: row.worker_count,
    activeUnitsCount: row.active_units_count,
    obstacles: row.obstacles,
    notes: row.notes,
    submittedBy: row.submitter.name,
    synced: true,
  };
}

function defectDto(row) {
  return {
    id: row.id,
    unitId: row.unit_id,
    unitCode: row.unit.code,
    area: row.area,
    description: row.description,
    severity: row.severity,
    status: row.status,
    reportedDate:
      row.reported_date ?? today(row.unit.project?.timezone, row.created_at),
    targetFixDate: row.target_date,
    photoUrl: row.photo_key
      ? dto.url("/field/defects/" + row.id + "/photo")
      : "",
    coordinate: dto.coord(row),
  };
}

async function listDailyReports(req, res) {
  const query = req.queryInput;
  const result = await m.daily_field_reports.findAndCountAll({
    where: {
      [Op.and]: [
        req.scope.projects ? { project_id: req.scope.projects } : {},
        req.actor.role.code === "field_supervisor"
          ? { submitted_by: req.actor.id }
          : {},
        {
          ...(query.projectId && { project_id: query.projectId }),
          ...(query.clusterId && { cluster_id: query.clusterId }),
          ...((query.dateFrom || query.dateTo) && {
            report_date: range(query.dateFrom, query.dateTo),
          }),
        },
      ],
    },
    include: reportInclude,
    ...page(query),
    order: order(query, { reportDate: "report_date" }, [
      ["report_date", "DESC"],
      ["id", "DESC"],
    ]),
  });
  return list(res, result.rows, result.count, query, reportDto);
}

async function createDailyReport(req, res) {
  const result = await syncReport(req, req.input, req.input.clientOfflineId);
  return send(
    res,
    reportDto(
      await m.daily_field_reports.findByPk(result.entityId, {
        include: reportInclude,
      }),
    ),
    { status: result.replayed ? 200 : 201 },
  );
}

async function listDefects(req, res) {
  const query = req.queryInput;
  const result = await m.tickets.findAndCountAll({
    where: {
      type: "defect",
      ...(query.status && { status: query.status }),
      ...(query.severity && { severity: query.severity }),
      ...match(query, ["area", "description", "ticket_code"]),
    },
    include: [defectInclude(req)],
    ...page(query),
    order: order(
      query,
      { targetFixDate: "target_date", reportedDate: "created_at" },
      [
        ["created_at", "DESC"],
        ["id", "DESC"],
      ],
    ),
  });
  return list(res, result.rows, result.count, query, defectDto);
}

async function createDefect(req, res) {
  await findUnit(req, req.input.unitId);
  const file = req.file
    ? await stored("defects", req.file.buffer, mime.picture)
    : null;
  const result = await withFile(file, () =>
    syncDefect(
      req,
      req.input,
      req.input.clientOfflineId,
      file,
      req.file ? digest(req.file.buffer) : null,
    ),
  );
  if (file && result.replayed) await storage.remove(file.key).catch(() => {});
  const row = await m.tickets.findByPk(result.entityId, {
    include: [defectInclude(req)],
  });
  ensure(row, 404, "Defect tidak ditemukan.");
  return send(res, defectDto(row), { status: result.replayed ? 200 : 201 });
}

async function downloadDefectPhoto(req, res) {
  const row = await m.tickets.findOne({
    where: { id: req.params.id, type: "defect" },
    include: [defectInclude(req)],
  });
  ensure(row?.photo_key, 404, "Foto tidak ditemukan.");
  return storage.download(req, res, row.photo_key, row.photo_type);
}

async function updateDefectStatus(req, res) {
  await db.transaction(async (transaction) => {
    const item = await m.tickets.findOne({
      where: { id: req.params.id, type: "defect" },
      include: [defectInclude(req)],
      transaction,
    });
    ensure(item, 404, "Defect tidak ditemukan.");
    const unit = await findUnit(req, item.unit_id, { lock: true, transaction });
    const row = await m.tickets.findByPk(item.id, { lock: true, transaction });
    const next = req.input.status;
    if (row.status === next) return;
    ensure(!unit.bast_signed_at, 409, "Unit sudah diserahterimakan.");
    ensure(
      (row.status === "open" && next === "fixing") ||
        (row.status === "fixing" && ["open", "verified"].includes(next)) ||
        (row.status === "verified" &&
          next === "open" &&
          req.actor.role.code !== "field_supervisor"),
      409,
      "Perubahan status defect tidak valid.",
    );
    const before = row.status;
    await row.update({ status: next }, { transaction });
    await audit(
      req,
      "defect_status",
      "unit",
      unit,
      transaction,
      { defectId: row.id, status: before },
      { defectId: row.id, status: next },
    );
  });
  const row = await m.tickets.findByPk(req.params.id, {
    include: [defectInclude(req)],
  });
  ensure(row, 404, "Defect tidak ditemukan.");
  return send(res, defectDto(row));
}

module.exports = {
  listDailyReports,
  createDailyReport,
  listDefects,
  createDefect,
  downloadDefectPhoto,
  updateDefectStatus,
};
