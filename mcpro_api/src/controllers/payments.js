const { db, models: m } = require("../models");
const { ensure, list, match, order, page, send } = require("../services/http");
const {
  audit,
  findUnit,
  unitJoin,
  unitQueryFilter,
} = require("../services/access");
const { stored, withFile } = require("../services/uploads");
const storage = require("../config/storage");
const dto = require("../services/dto");

function paymentDto(row) {
  return {
    id: row.id,
    unitId: row.unit_id,
    unitCode: row.unit.code,
    terminNumber: row.termin_number,
    label: row.label,
    dueDate: row.due_date,
    amount: Number(row.amount),
    status: row.status,
    party: row.party,
    linkedMilestone: row.milestone?.name ?? "",
    linkedMilestoneId: row.linked_milestone,
    validatedProgress:
      row.milestone?.progress_percent ?? row.unit.overall_progress,
    invoiceUrl: row.invoice_key
      ? dto.url("/payments/" + row.id + "/invoice")
      : null,
    receiptUrl: row.receipt_key
      ? dto.url("/payments/" + row.id + "/receipt")
      : null,
  };
}

function paymentWhere(req) {
  const query = req.queryInput || {};
  return {
    ...(req.actor.role.code === "buyer"
      ? { party: "buyer" }
      : query.party
        ? { party: query.party }
        : {}),
    ...(query.status && { status: query.status }),
    ...match(query, ["label", "$unit.code$"]),
  };
}

async function listPayments(req, res) {
  const query = req.queryInput;
  const result = await m.payment_termins.findAndCountAll({
    where: paymentWhere(req),
    include: [unitJoin(req, unitQueryFilter(query)), "milestone"],
    ...page(query),
    order: order(query, { dueDate: "due_date", status: "status" }, [
      ["due_date", "ASC"],
      ["id", "ASC"],
    ]),
  });
  return list(res, result.rows, result.count, query, paymentDto);
}

async function writePayment(req, res) {
  const method = req.method.toLowerCase();
  const value = req.input;
  const id = await db.transaction(async (transaction) => {
    const unit = await findUnit(req, value.unitId, { transaction, lock: true });
    if (value.linkedMilestoneId)
      ensure(
        await m.milestones.findOne({
          where: { id: value.linkedMilestoneId, unit_id: unit.id },
          transaction,
        }),
        422,
        "Milestone termin tidak sesuai unit.",
      );
    const previous = req.params.id
      ? await m.payment_termins.findOne({
          where: { id: req.params.id, unit_id: unit.id },
          lock: true,
          transaction,
        })
      : null;
    if (req.params.id) ensure(previous, 404, "Termin tidak ditemukan.");
    const values = {
      unit_id: unit.id,
      termin_number: value.terminNumber,
      label: value.label,
      due_date: value.dueDate,
      amount: value.amount,
      status: value.status,
      party: value.party,
      linked_milestone: value.linkedMilestoneId,
    };
    const before = previous?.toJSON();
    const saved = previous
      ? await previous.update(values, { transaction })
      : await m.payment_termins.create(values, { transaction });
    await audit(
      req,
      previous ? "update_payment" : "create_payment",
      "unit",
      unit,
      transaction,
      before,
      saved.toJSON(),
    );
    return saved.id;
  });
  const row = await m.payment_termins.findByPk(id, {
    include: ["unit", "milestone"],
  });
  return send(res, paymentDto(row), { status: method === "post" ? 201 : 200 });
}

function downloadPaymentFile(kind) {
  const key = kind + "_key";
  return async (req, res) => {
    const row = await m.payment_termins.findOne({
      where: { id: req.params.id, ...paymentWhere(req) },
      include: [unitJoin(req)],
    });
    ensure(row?.[key], 404, "Berkas termin tidak ditemukan.");
    return storage.download(
      req,
      res,
      row[key],
      "application/pdf",
      kind + "-" + row.termin_number + ".pdf",
    );
  };
}

function uploadPaymentFile(kind) {
  const key = kind + "_key";
  return async (req, res) => {
    ensure(req.file, 422, "Unggah berkas PDF.");
    const item = await m.payment_termins.findOne({
      where: { id: req.params.id },
      include: [unitJoin(req)],
    });
    ensure(item, 404, "Termin tidak ditemukan.");
    const file = await stored("payments", req.file.buffer, ["application/pdf"]);
    const previous = await withFile(file, () =>
      db.transaction(async (transaction) => {
        const unit = await findUnit(req, item.unit_id, {
          transaction,
          lock: true,
        });
        const row = await m.payment_termins.findByPk(item.id, {
          transaction,
          lock: true,
        });
        const old = row[key];
        await row.update({ [key]: file.key }, { transaction });
        await audit(req, "upload_" + kind, "unit", unit, transaction, null, {
          paymentId: row.id,
        });
        return old;
      }),
    );
    if (previous) await storage.remove(previous).catch(() => {});
    return send(res, { fileUrl: dto.url("/payments/" + item.id + "/" + kind) });
  };
}

module.exports = {
  listPayments,
  writePayment,
  downloadPaymentFile,
  uploadPaymentFile,
};
