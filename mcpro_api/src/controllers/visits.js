const { db, models: m } = require("../models");
const {
  ensure,
  list,
  order,
  page,
  range,
  send,
  today,
} = require("../services/http");
const {
  audit,
  findUnit,
  unitJoin,
  unitQueryFilter,
} = require("../services/access");
const { notify, projectStaff } = require("../services/delivery");

const people = {
  association: "buyer",
  include: [{ association: "user", attributes: ["id", "name"] }],
};

function visitDto(row) {
  return {
    id: row.id,
    unitId: row.unit_id,
    unitCode: row.unit.code,
    buyerName: row.buyer.user.name,
    visitDate: row.visit_date,
    timeSlot: row.time_slot,
    visitorCount: row.visitor_count,
    notes: row.notes ?? "",
    status: row.status,
  };
}

async function listVisits(req, res) {
  const query = req.queryInput;
  const result = await m.site_visits.findAndCountAll({
    where: {
      ...(req.actor.role.code === "buyer" && {
        buyer_id: req.scope.buyerId || [],
      }),
      ...(query.status && { status: query.status }),
      ...((query.dateFrom || query.dateTo) && {
        visit_date: range(query.dateFrom, query.dateTo),
      }),
    },
    include: [unitJoin(req, unitQueryFilter(query)), people],
    ...page(query),
    order: order(query, { visitDate: "visit_date" }, [
      ["visit_date", "ASC"],
      ["id", "ASC"],
    ]),
  });
  return list(res, result.rows, result.count, query, visitDto);
}

async function requestVisit(req, res) {
  const value = req.input;
  const row = await db.transaction(async (transaction) => {
    const unit = await findUnit(req, value.unitId, { transaction, lock: true });
    const project = await m.projects.findByPk(unit.project_id, { transaction });
    ensure(
      req.scope.buyerId && value.visitDate >= today(project.timezone),
      422,
      "Tanggal kunjungan tidak valid.",
    );
    const label = {
      "Asia/Jakarta": "WIB",
      "Asia/Makassar": "WITA",
      "Asia/Jayapura": "WIT",
    }[project.timezone];
    const slot = value.timeSlot.replace(/ (?:WIB|WITA|WIT)$/, "") + " " + label;
    const previous = await m.site_visits.findOne({
      where: {
        buyer_id: req.scope.buyerId,
        unit_id: unit.id,
        visit_date: value.visitDate,
        time_slot: slot,
        status: ["requested", "confirmed"],
      },
      transaction,
    });
    ensure(!previous, 409, "Permintaan kunjungan untuk jadwal ini sudah ada.");
    const visit = await m.site_visits.create(
      {
        unit_id: unit.id,
        buyer_id: req.scope.buyerId,
        visit_date: value.visitDate,
        time_slot: slot,
        visitor_count: value.visitorCount,
        notes: value.notes,
      },
      { transaction },
    );
    await audit(req, "request_visit", "unit", unit, transaction, null, {
      visitId: visit.id,
    });
    await notify(
      await projectStaff(unit.project_id, ["pm", "marketing"], transaction),
      {
        key: "visit:" + visit.id,
        title: "Permintaan kunjungan " + unit.code,
        body: value.visitDate + " " + slot,
        category: "announcement",
        unitId: unit.id,
        projectId: unit.project_id,
      },
      transaction,
    );
    return visit;
  });
  return send(
    res,
    visitDto(
      await m.site_visits.findByPk(row.id, {
        include: [unitJoin(req), people],
      }),
    ),
    { status: 201 },
  );
}

async function updateVisit(req, res) {
  const result = await db.transaction(async (transaction) => {
    const row = await m.site_visits.findOne({
      where: { id: req.params.id },
      include: [unitJoin(req), people],
      lock: true,
      transaction,
    });
    ensure(row, 404, "Kunjungan tidak ditemukan.");
    const before = row.status;
    if (before === req.input.status) return visitDto(row);
    ensure(before !== "cancelled", 409, "Kunjungan sudah dibatalkan.");
    await row.update({ status: req.input.status }, { transaction });
    await audit(
      req,
      "visit_status",
      "unit",
      row.unit,
      transaction,
      { status: before },
      { visitId: row.id, status: row.status },
    );
    await notify(
      [row.buyer.user.id],
      {
        key: "visit:" + row.id + ":" + row.status,
        category: "announcement",
        title: "Status kunjungan " + row.unit.code,
        body:
          row.status === "confirmed"
            ? "Kunjungan dikonfirmasi."
            : "Kunjungan dibatalkan.",
        projectId: row.unit.project_id,
        unitId: row.unit_id,
      },
      transaction,
    );
    return visitDto(row);
  });
  return send(res, result);
}

module.exports = { listVisits, requestVisit, updateVisit };
