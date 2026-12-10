const { randomUUID } = require("node:crypto");
const { db, models: m } = require("../models");
const { Op, ensure, send } = require("../services/http");
const { audit, findUnit, unitWhere } = require("../services/access");
const { channels, notify } = require("../services/delivery");
const { scheduleFor } = require("../services/schedule");
const { getUnitDetails, findProjectOrThrow } = require("../services/units");

async function scopedStaff(userId, projectId, role, transaction) {
  const user = await m.users.findOne({
    where: { id: userId, is_active: true },
    include: [{ association: "role", required: true, where: { code: role } }],
    transaction,
    lock: true,
  });
  ensure(user, 422, "Akun petugas tidak valid.");
  const member = await m.project_members.findOne({
    where: { user_id: userId, project_id: projectId },
    transaction,
  });
  ensure(member, 422, "Petugas belum diberi akses proyek ini.");
}

async function assign(req, units, value, transaction) {
  const projectId = units[0].project_id;
  const changes = {};
  if (value.supervisorId !== undefined) {
    if (value.supervisorId)
      await scopedStaff(
        value.supervisorId,
        projectId,
        "field_supervisor",
        transaction,
      );
    changes.supervisor_id = value.supervisorId;
  }
  if (value.marketingId !== undefined) {
    if (value.marketingId)
      await scopedStaff(value.marketingId, projectId, "marketing", transaction);
    changes.marketing_id = value.marketingId;
  }
  if (value.contractorName !== undefined)
    changes.contractor_name = value.contractorName;
  if (value.buyerIds !== undefined)
    ensure(
      req.actor.role.code === "admin" && units.length === 1,
      403,
      "Mapping buyer memerlukan Admin dan satu unit.",
    );
  if (value.inviteChannel)
    ensure(
      value.buyerIds && channels().includes(value.inviteChannel),
      422,
      "Kanal undangan belum tersedia.",
    );
  for (const unit of units) {
    const before = {
      supervisorId: unit.supervisor_id,
      marketingId: unit.marketing_id,
      contractorName: unit.contractor_name,
    };
    const after = { ...before };
    if (value.buyerIds !== undefined) {
      const ids = [...new Set(value.buyerIds)];
      const buyers = await m.buyers.findAll({
        where: { user_id: ids },
        include: [
          {
            association: "user",
            required: true,
            where: { is_active: true },
            include: [
              { association: "role", required: true, where: { code: "buyer" } },
            ],
          },
        ],
        transaction,
        lock: true,
      });
      ensure(
        buyers.length === ids.length,
        422,
        "Satu atau beberapa akun buyer tidak valid.",
      );
      const current = await m.unit_buyers.findAll({
        where: { unit_id: unit.id },
        include: [],
        transaction,
      });
      const oldIds = current.map((item) => item.buyer_id);
      before.buyerIds = (
        await m.buyers.findAll({ where: { id: oldIds }, transaction })
      ).map((buyer) => buyer.user_id);
      after.buyerIds = ids;
      if (value.inviteChannel === "whatsapp")
        ensure(
          buyers
            .filter((buyer) => !oldIds.includes(buyer.id))
            .every(
              (buyer) =>
                buyer.user.wa_notif &&
                buyer.user.consent_at &&
                buyer.user.phone,
            ),
          422,
          "Buyer baru harus menyetujui notifikasi WhatsApp.",
        );
      await m.unit_buyers.destroy({
        where: {
          unit_id: unit.id,
          buyer_id: { [Op.notIn]: buyers.map((row) => row.id) },
        },
        transaction,
      });
      if (!buyers.length)
        await m.unit_buyers.destroy({
          where: { unit_id: unit.id },
          transaction,
        });
      const additions = buyers.filter((buyer) => !oldIds.includes(buyer.id));
      await m.unit_buyers.bulkCreate(
        additions.map((buyer) => ({ unit_id: unit.id, buyer_id: buyer.id })),
        { transaction },
      );
      if (value.inviteChannel && additions.length)
        await notify(
          additions.map((row) => row.user_id),
          {
            key: "invite:" + randomUUID(),
            category: "announcement",
            title: "Undangan Midland Build Tracker",
            body:
              "Unit " +
              unit.code +
              " telah ditautkan ke akun Anda. Masuk dengan email terdaftar.",
            unitId: unit.id,
            projectId,
            channels: ["in_app", value.inviteChannel],
          },
          transaction,
        );
    }
    await unit.update(changes, { transaction });
    Object.assign(after, {
      supervisorId: unit.supervisor_id,
      marketingId: unit.marketing_id,
      contractorName: unit.contractor_name,
    });
    await audit(req, "assign", "unit", unit, transaction, before, after);
  }
}

async function assignUnit(req, res) {
  await db.transaction(async (transaction) => {
    const unit = await findUnit(req, req.params.id, {
      lock: true,
      transaction,
    });
    await assign(req, [unit], req.input, transaction);
  });
  return send(res, await getUnitDetails(req, req.params.id));
}

async function assignBlock(req, res) {
  const count = await db.transaction(async (transaction) => {
    const rows = await m.units.findAll({
      where: unitWhere(req, { cluster_block_id: req.input.clusterId }),
      lock: true,
      transaction,
      order: [["id", "ASC"]],
    });
    ensure(rows.length, 404, "Blok tidak memiliki unit yang dapat diakses.");
    await assign(req, rows, req.input, transaction);
    return rows.length;
  });
  return send(res, { updated: count });
}

async function saveBaseline(req, res) {
  const value = req.input;
  const count = await db.transaction(async (transaction) => {
    const rows = await m.units.findAll({
      where: unitWhere(
        req,
        value.unitId
          ? { id: value.unitId }
          : { cluster_block_id: value.clusterId },
      ),
      lock: true,
      transaction,
      order: [["id", "ASC"]],
    });
    ensure(rows.length, 404, "Unit tidak ditemukan.");
    const project = await findProjectOrThrow(rows[0].project_id, transaction);
    for (const unit of rows) {
      const stages = await m.milestones.findAll({
        where: { unit_id: unit.id },
        transaction,
      });
      const stage = stages.find(
        (item) => item.order_no === value.milestoneOrder,
      );
      ensure(
        stage,
        422,
        "Milestone tidak ditemukan pada unit " + unit.code + ".",
      );
      const before = {
        plannedStart: stage.planned_start,
        plannedEnd: stage.planned_end,
        milestoneId: stage.id,
      };
      if (
        before.plannedStart === value.plannedStart &&
        before.plannedEnd === value.plannedEnd
      )
        continue;
      await m.baselines.create(
        {
          milestone_id: stage.id,
          changed_by: req.actor.id,
          planned_start: value.plannedStart,
          planned_end: value.plannedEnd,
        },
        { transaction },
      );
      await stage.update(
        { planned_start: value.plannedStart, planned_end: value.plannedEnd },
        { transaction },
      );
      await unit.update(scheduleFor(unit, stages, project.timezone).current, {
        transaction,
      });
      await audit(req, "baseline", "unit", unit, transaction, before, {
        milestoneId: stage.id,
        plannedStart: stage.planned_start,
        plannedEnd: stage.planned_end,
      });
    }
    return rows.length;
  });
  return send(res, { updated: count });
}

module.exports = { assignUnit, assignBlock, saveBaseline };
