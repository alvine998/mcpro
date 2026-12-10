const { randomUUID } = require("node:crypto");
const { db, models: m } = require("../models");
const {
  Op,
  dayAdd,
  ensure,
  list,
  match,
  order,
  page,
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
const { mime, stored, withFile } = require("../services/uploads");
const storage = require("../config/storage");
const dto = require("../services/dto");

function ticketDto(row) {
  return {
    id: row.id,
    unitId: row.unit_id,
    unitCode: row.unit.code,
    ticketCode: row.ticket_code,
    type: row.type,
    category: row.category,
    title: row.title || row.area,
    description: row.description,
    severity: row.severity,
    status:
      row.type === "defect"
        ? { open: "open", fixing: "in_progress", verified: "resolved" }[
            row.status
          ]
        : row.status,
    priority: row.priority,
    createdAt: row.created_at,
    targetDate: row.target_date,
    assignedTo: row.assigned_to ?? "",
    photoUrl: row.photo_key
      ? dto.url("/tickets/" + row.id + "/photo")
      : undefined,
    lastReply: row.last_reply ?? undefined,
    overdue:
      !["resolved", "verified"].includes(row.status) &&
      row.target_date < today(row.unit.project?.timezone),
  };
}

function ticketVisibility(req) {
  if (req.actor.role.code === "buyer")
    return { type: "complaint", submitted_by: req.actor.id };
  return {};
}

async function listTickets(req, res) {
  const query = req.queryInput;
  const states = {
    open: ["open"],
    in_progress: ["in_progress", "fixing"],
    resolved: ["resolved", "verified"],
  };
  const result = await m.tickets.findAndCountAll({
    where: {
      [Op.and]: [
        ticketVisibility(req),
        {
          ...(query.type && { type: query.type }),
          ...(query.status && { status: states[query.status] }),
          ...match(query, ["title", "area", "ticket_code", "description"]),
        },
      ],
    },
    include: [unitJoin(req, unitQueryFilter(query), ["project"])],
    ...page(query),
    order: order(
      query,
      { targetDate: "target_date", createdAt: "created_at" },
      [
        ["created_at", "DESC"],
        ["id", "DESC"],
      ],
    ),
  });
  return list(res, result.rows, result.count, query, ticketDto);
}

async function createTicket(req, res) {
  const value = req.input;
  const initial = await findUnit(req, value.unitId);
  const photo = req.file
    ? await stored("complaints", req.file.buffer, mime.picture)
    : null;
  const ticket = await withFile(photo, () =>
    db.transaction(async (transaction) => {
      const unit = await findUnit(req, initial.id, { transaction, lock: true });
      const project = await m.projects.findByPk(unit.project_id, {
        transaction,
      });
      const due = dayAdd(
        today(project.timezone),
        { high: 2, medium: 5, low: 7 }[value.priority],
      );
      const row = await m.tickets.create(
        {
          ticket_code: "TKT-" + randomUUID().toUpperCase(),
          unit_id: unit.id,
          type: "complaint",
          category: value.category,
          title: value.title,
          description: value.description,
          priority: value.priority,
          severity: "minor",
          target_date: due,
          photo_key: photo?.key,
          photo_type: photo?.type,
          submitted_by: req.actor.id,
        },
        { transaction },
      );
      await audit(req, "create_complaint", "unit", unit, transaction, null, {
        ticketId: row.id,
      });
      await notify(
        await projectStaff(unit.project_id, ["pm"], transaction),
        {
          key: "complaint:" + row.id,
          title: "Komplain " + unit.code,
          body: value.title,
          projectId: unit.project_id,
          unitId: unit.id,
          category: "ticket",
        },
        transaction,
      );
      row.unit = unit;
      row.unit.project = project;
      return row;
    }),
  );
  return send(res, ticketDto(ticket), { status: 201 });
}

async function updateTicket(req, res) {
  const value = req.input;
  const result = await db.transaction(async (transaction) => {
    const row = await m.tickets.findOne({
      where: { id: req.params.id },
      include: [unitJoin(req, {}, ["project"])],
      transaction,
      lock: true,
    });
    ensure(row, 404, "Tiket tidak ditemukan.");
    const previous = ticketDto(row);
    const states = {
      open: "open",
      in_progress: "fixing",
      resolved: "verified",
    };
    if (row.type === "defect" && value.status)
      ensure(!row.unit.bast_signed_at, 409, "Unit sudah diserahterimakan.");
    await row.update(
      {
        ...(value.assignedTo !== undefined && {
          assigned_to: value.assignedTo,
        }),
        ...(value.status && {
          status: row.type === "defect" ? states[value.status] : value.status,
        }),
        ...(value.reply && { last_reply: value.reply }),
        ...(value.targetDate && { target_date: value.targetDate }),
      },
      { transaction },
    );
    const next = ticketDto(row);
    await audit(
      req,
      "update_ticket",
      "unit",
      row.unit,
      transaction,
      previous,
      next,
    );
    if (
      row.type === "complaint" &&
      (previous.status !== next.status || previous.lastReply !== next.lastReply)
    ) {
      await notify(
        [row.submitted_by],
        {
          key: "ticket:" + randomUUID(),
          category: "ticket",
          title: "Tiket " + row.ticket_code,
          body: value.reply || "Status tiket diperbarui.",
          unitId: row.unit_id,
          projectId: row.unit.project_id,
        },
        transaction,
      );
    }
    return next;
  });
  return send(res, result);
}

async function downloadTicketPhoto(req, res) {
  const row = await m.tickets.findOne({
    where: { id: req.params.id, ...ticketVisibility(req) },
    include: [unitJoin(req)],
  });
  ensure(row?.photo_key, 404, "Foto tidak ditemukan.");
  return storage.download(req, res, row.photo_key, row.photo_type);
}

module.exports = {
  listTickets,
  createTicket,
  updateTicket,
  downloadTicketPhoto,
};
