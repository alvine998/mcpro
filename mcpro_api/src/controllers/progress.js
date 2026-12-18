const { models: m } = require("../models");
const {
  ApiError,
  ensure,
  like,
  list,
  order,
  page,
  send,
  today,
} = require("../services/http");
const { findUnit, unitJoin, unitWhere } = require("../services/access");
const dto = require("../services/dto");
const { syncBlockUnitProgress, syncProgress, review } = require("../services/progress");
const { getUnitDetails } = require("../services/units");

const approvalJoin = (req) => [
  unitJoin(req, {}, ["project"]),
  "milestone",
  { association: "submitter", attributes: ["id", "name"] },
  { association: "approvals" },
  {
    association: "media",
    separate: true,
    order: [["taken_at", "ASC"]],
    include: ["unit", "milestone", "uploader"],
  },
];

async function submitMilestoneProgress(req, res) {
  const result = await syncProgress(
    req,
    { ...req.input, ...req.params },
    req.input.clientOfflineId,
  );
  return send(
    res,
    {
      ...result,
      updateId: result.entityId,
      unit: await getUnitDetails(req, result.unitId),
      queuedOffline: false,
    },
    {
      status: result.replayed ? 200 : 201,
      message: "Progres dikirim ke antrian verifikasi PM.",
    },
  );
}

async function submitBlockProgress(req, res) {
  const input = req.input;
  const units = await m.units.findAll({
    where: unitWhere(req, {
      project_id: input.projectId,
      cluster_block_id: input.clusterId,
    }),
    attributes: ["id", "code"],
  });
  ensure(units.length, 404, "Tidak ada unit yang dapat diakses pada blok ini.");
  const project = await m.projects.findByPk(input.projectId);
  const day = input.updateDate || today(project.timezone);
  const results = [];
  for (const unit of units) {
    try {
      const result = await syncBlockUnitProgress(req, unit.id, {
        ...input,
        updateDate: day,
      });
      results.push({ unitId: unit.id, status: "synced", ...result });
    } catch (error) {
      results.push({
        unitId: unit.id,
        status: "failed",
        httpStatus: error instanceof ApiError ? error.status : 500,
        message:
          error instanceof ApiError
            ? error.message
            : "Gagal menyimpan progres.",
      });
    }
  }
  return send(res, results, {
    toastType: results.some((row) => row.status === "failed")
      ? "warning"
      : "success",
  });
}

async function listPendingApprovals(req, res) {
  const query = req.queryInput;
  const search = query.q || query.search;
  const include = approvalJoin(req);
  include[0].where = unitWhere(req, {
    ...(query.projectId && { project_id: query.projectId }),
    ...(query.unitId && { id: query.unitId }),
    ...(search && { code: like(search) }),
  });
  const result = await m.progress_updates.findAndCountAll({
    where: { approval_status: "pending_pm" },
    include,
    subQuery: false,
    distinct: true,
    ...page(query),
    order: order(
      query,
      { updateDate: "update_date", createdAt: "created_at" },
      [
        ["created_at", "ASC"],
        ["id", "ASC"],
      ],
    ),
  });
  return list(res, result.rows, result.count, query, dto.approval);
}

async function decideApproval(req, res) {
  return send(res, await review(req, req.params.updateId, req.input));
}

async function getUnitHistory(req, res) {
  const unit = await findUnit(req, req.params.id);
  const query = req.queryInput;
  if (["buyer", "marketing", "finance"].includes(req.actor.role.code)) {
    const result = await m.progress_history.findAndCountAll({
      where: { unit_id: unit.id },
      ...page(query),
      order: [
        ["approved_at", "DESC"],
        ["id", "DESC"],
      ],
    });
    return list(res, result.rows, result.count, query, (row) => ({
      id: row.id,
      entityName: "unit",
      entityId: row.unit_id,
      projectId: unit.project_id,
      action: "approve_progress",
      createdAt: row.approved_at,
      after: {
        milestoneId: row.milestone_id,
        progressPercent: row.progress_percent,
        overallProgress: row.overall_progress,
      },
    }));
  }
  const result = await m.audit_logs.findAndCountAll({
    where: { entity_name: "unit", entity_id: unit.id },
    include: [{ association: "actor", attributes: ["id", "name"] }],
    ...page(query),
    order: [
      ["created_at", "DESC"],
      ["id", "DESC"],
    ],
  });
  return list(res, result.rows, result.count, query, dto.auditEntry);
}

module.exports = {
  submitMilestoneProgress,
  submitBlockProgress,
  listPendingApprovals,
  decideApproval,
  getUnitHistory,
};
