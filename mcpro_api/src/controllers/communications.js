const { db, models: m } = require("../models");
const { Op, ensure, list, order, page, send } = require("../services/http");
const { audit, projectAccess, unitWhere } = require("../services/access");
const { channels, notify } = require("../services/delivery");
const dto = require("../services/dto");

function listAnnouncementChannels(req, res) {
  return send(res, channels());
}

async function createAnnouncement(req, res) {
  const value = req.input;
  const selected = [...new Set(value.channels)];
  ensure(
    selected.every((item) => channels().includes(item)),
    422,
    "Kanal pengumuman belum tersedia.",
  );
  ensure(
    value.audience === "all" || value.projectId,
    422,
    "Pilih proyek tujuan.",
  );
  if (value.audience === "cluster")
    ensure(value.clusterId, 422, "Pilih cluster tujuan.");
  if (value.audience === "unit")
    ensure(value.unitId, 422, "Pilih unit tujuan.");
  if (value.projectId && value.audience !== "all")
    projectAccess(req, value.projectId);
  const result = await db.transaction(async (transaction) => {
    const units = await m.units.findAll({
      where: unitWhere(req, {
        ...(value.audience !== "all" && { project_id: value.projectId }),
        ...(value.audience === "cluster" && {
          cluster_block_id: value.clusterId,
        }),
        ...(value.audience === "unit" && { id: value.unitId }),
      }),
      attributes: ["id"],
      transaction,
    });
    const mappings = await m.unit_buyers.findAll({
      where: { unit_id: units.map((unit) => unit.id) },
      attributes: ["buyer_id"],
      transaction,
    });
    const mapped = await m.buyers.findAll({
      where: { id: [...new Set(mappings.map((row) => row.buyer_id))] },
      attributes: ["user_id"],
      include: [
        {
          association: "user",
          required: true,
          attributes: [],
          where: { is_active: true },
        },
      ],
      transaction,
    });
    ensure(mapped.length, 422, "Tidak ada buyer aktif dalam audiens ini.");
    const row = await m.announcements.create(
      {
        ...(value.audience !== "all" && { project_id: value.projectId }),
        ...(value.audience === "cluster" && { cluster_id: value.clusterId }),
        ...(value.audience === "unit" && { unit_id: value.unitId }),
        title: value.title,
        body: value.body,
        sent_by: req.actor.id,
        channels: selected,
        audience_count: mapped.length,
      },
      { transaction },
    );
    await notify(
      mapped.map((item) => item.user_id),
      {
        key: "announcement:" + row.id,
        category: "announcement",
        title: value.title,
        body: value.body,
        channels: selected,
        projectId: row.project_id,
        unitId: row.unit_id,
      },
      transaction,
    );
    await audit(req, "send", "announcement", row, transaction, null, {
      audience: value.audience,
      audienceCount: mapped.length,
      channels: selected,
    });
    return { id: row.id, audienceCount: mapped.length, channels: selected };
  });
  return send(res, result, { status: 201 });
}

async function listNotifications(req, res) {
  const query = req.queryInput;
  const result = await m.notifications.findAndCountAll({
    where: {
      user_id: req.actor.id,
      ...(query.projectId && { project_id: query.projectId }),
      ...(query.unread && {
        read_at: query.unread === "true" ? null : { [Op.ne]: null },
      }),
    },
    ...page(query),
    order: order(query, { createdAt: "created_at" }, [
      ["created_at", "DESC"],
      ["id", "DESC"],
    ]),
  });
  return list(res, result.rows, result.count, query, dto.notification);
}

async function markNotificationsRead(req, res) {
  const query = req.queryInput;
  const [marked] = await m.notifications.update(
    { read_at: new Date() },
    { where: { user_id: req.actor.id, read_at: null } },
  );
  await audit(req, "read_all_notifications", "notification", { id: req.actor.id }, undefined, null, { marked });
  const result = await m.notifications.findAndCountAll({
    where: { user_id: req.actor.id },
    ...page(query),
    order: [
      ["created_at", "DESC"],
      ["id", "DESC"],
    ],
  });
  return list(res, result.rows, result.count, query, dto.notification);
}

module.exports = {
  listAnnouncementChannels,
  createAnnouncement,
  listNotifications,
  markNotificationsRead,
};
