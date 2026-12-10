const { db, models: m } = require("../models");
const { ensure, like, list, order, page, send } = require("../services/http");
const { audit, findUnit, unitWhere } = require("../services/access");
const {
  createUnitRecord,
  getUnitDetails,
  findProjectOrThrow,
  unitFilterWhere,
  unitValues,
} = require("../services/units");
const dto = require("../services/dto");

const unitOrders = {
  code: "code",
  overallProgress: "overall_progress",
  plannedProgress: "planned_progress",
  lastUpdatedAt: "last_progress_at",
  delayDays: "delay_days",
  estimatedHandover: "estimated_handover",
  scheduleStatus: "schedule_status",
};

async function listUnits(req, res) {
  const query = req.queryInput;
  const include = dto.unitIncludes.map((item) => {
    if (item === "cluster" && (query.blockName || query.clusterName)) {
      return {
        association: "cluster",
        required: true,
        where: {
          ...(query.blockName && { block_name: query.blockName }),
          ...(query.clusterName && { cluster_name: query.clusterName }),
        },
      };
    }
    if (item.association === "supervisor" && query.supervisorName)
      return {
        ...item,
        required: true,
        where: { name: like(query.supervisorName) },
      };
    return item;
  });
  const result = await m.units.findAndCountAll({
    where: unitWhere(req, unitFilterWhere(query)),
    include,
    distinct: true,
    ...page(query),
    order: order(query, unitOrders, [
      ["code", "ASC"],
      ["id", "ASC"],
    ]),
  });
  return list(res, result.rows, result.count, query, (row) =>
    dto.unit(row, req),
  );
}

async function getUnit(req, res) {
  return send(res, await getUnitDetails(req, req.params.id));
}

async function createUnit(req, res) {
  const row = await db.transaction((transaction) =>
    createUnitRecord(req, req.input, transaction),
  );
  return send(res, await getUnitDetails(req, row.id), { status: 201 });
}

async function updateUnit(req, res) {
  await db.transaction(async (transaction) => {
    await findProjectOrThrow(req.input.projectId, transaction, true);
    const row = await findUnit(req, req.params.id, { lock: true, transaction });
    ensure(
      row.project_id === req.input.projectId &&
        row.unit_type_id === req.input.unitTypeId &&
        !req.input.templateId,
      409,
      "Proyek, tipe, dan template unit yang sudah memiliki milestone tidak dapat diganti.",
    );
    const before = row.toJSON();
    await row.update(await unitValues(req.input, transaction), { transaction });
    await audit(req, "update", "unit", row, transaction, before, row.toJSON());
  });
  return send(res, await getUnitDetails(req, req.params.id));
}

async function deleteUnit(req, res) {
  const current = await findUnit(req, req.params.id);
  await db.transaction(async (transaction) => {
    await findProjectOrThrow(current.project_id, transaction, true);
    const row = await findUnit(req, req.params.id, { lock: true, transaction });
    await row.destroy({ transaction });
    await m.projects.decrement("total_units", {
      where: { id: row.project_id },
      transaction,
    });
    await audit(req, "delete", "unit", row, transaction, row.toJSON());
  });
  return send(res, { id: req.params.id, deleted: true });
}

module.exports = { listUnits, getUnit, createUnit, updateUnit, deleteUnit };
