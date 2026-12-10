const bcrypt = require("bcryptjs");
const { db, models: m } = require("../models");
const {
  Op,
  ensure,
  list,
  match,
  order,
  page,
  send,
} = require("../services/http");
const { audit, projectAccess } = require("../services/access");
const { encrypt } = require("../services/crypto");
const dto = require("../services/dto");

function publicUser(row) {
  return dto.profile(
    row,
    (row.projects || []).map((project) => project.id),
  );
}

function auditUser(row) {
  const record = publicUser(row);
  delete record.email;
  delete record.phone;
  return record;
}

async function listRoles(req, res) {
  return send(
    res,
    (await m.roles.findAll({ order: [["code", "ASC"]] })).map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
    })),
  );
}

async function listUsers(req, res) {
  const query = req.queryInput;
  const role = req.actor.role.code;
  if (role === "pm")
    ensure(
      query.projectId && query.role === "field_supervisor",
      403,
      "Pilih proyek dan peran pengawas.",
    );
  if (query.projectId) projectAccess(req, query.projectId);
  const members = query.projectId
    ? await m.project_members.findAll({
        where: { project_id: query.projectId },
        raw: true,
      })
    : null;
  const result = await m.users.findAndCountAll({
    where: {
      ...(members && { id: members.map((item) => item.user_id) }),
      ...(query.active && { is_active: query.active === "true" }),
      ...match(query, ["name", "email"]),
    },
    include: [
      {
        association: "role",
        required: true,
        ...(query.role && { where: { code: query.role } }),
      },
      { association: "projects", through: { attributes: [] } },
    ],
    ...page(query),
    distinct: true,
    order: order(query, { name: "name", email: "email" }, [
      ["name", "ASC"],
      ["id", "ASC"],
    ]),
  });
  return list(res, result.rows, result.count, query, (row) =>
    role === "admin"
      ? publicUser(row)
      : { id: row.id, name: row.name, role: row.role.code },
  );
}

async function getUser(req, res) {
  const row = await m.users.findByPk(req.params.id, {
    include: ["role", "projects"],
  });
  ensure(row, 404, "Pengguna tidak ditemukan.");
  return send(res, publicUser(row));
}

async function writeUser(req, res) {
  const method = req.method.toLowerCase();
  const input = req.input;
  const password = input?.password
    ? await bcrypt.hash(input.password, 12)
    : undefined;
  const output = await db.transaction(async (transaction) => {
    const previous = req.params.id
      ? await m.users.findByPk(req.params.id, { lock: true, transaction })
      : null;
    if (req.params.id) ensure(previous, 404, "Pengguna tidak ditemukan.");
    if (previous) {
      previous.role = await m.roles.findByPk(previous.role_id, { transaction });
      previous.projects = await previous.getProjects({ transaction });
    }
    const before = previous ? auditUser(previous) : null;
    if (method === "delete") {
      ensure(
        previous.id !== req.actor.id,
        409,
        "Akun sendiri tidak dapat dinonaktifkan.",
      );
      await previous.update(
        { is_active: false, otp_code_hash: null, otp_expires_at: null },
        { transaction },
      );
      await m.sessions.destroy({
        where: { user_id: previous.id },
        transaction,
      });
      await audit(
        req,
        "deactivate",
        "user",
        previous,
        transaction,
        before,
        auditUser(previous),
      );
      return publicUser(previous);
    }
    ensure(
      previous?.id !== req.actor.id || (input.role === "admin" && input.active),
      409,
      "Peran dan status admin sendiri tidak dapat diubah.",
    );
    const role = await m.roles.findOne({
      where: { code: input.role },
      transaction,
    });
    ensure(role, 422, "Jalankan seed peran terlebih dahulu.");
    const projectIds = [...new Set(input.projectIds)];
    const projects = await m.projects.findAll({
      where: { id: projectIds },
      transaction,
    });
    ensure(
      projects.length === projectIds.length,
      422,
      "Cakupan proyek tidak valid.",
    );
    if (previous && previous.role_id !== role.id) {
      const buyer = await m.buyers.findOne({
        where: { user_id: previous.id },
        transaction,
      });
      const assigned = await m.units.count({
        where: {
          [Op.or]: [
            { supervisor_id: previous.id },
            { marketing_id: previous.id },
          ],
        },
        transaction,
      });
      const linked = buyer
        ? await m.unit_buyers.count({
            where: { buyer_id: buyer.id },
            transaction,
          })
        : 0;
      ensure(
        !assigned && !linked,
        409,
        "Lepaskan penugasan unit sebelum mengubah peran.",
      );
    }
    if (previous && ["field_supervisor", "marketing"].includes(input.role)) {
      const field =
        input.role === "field_supervisor" ? "supervisor_id" : "marketing_id";
      const assignments = await m.units.findAll({
        where: { [field]: previous.id },
        attributes: ["project_id"],
        transaction,
      });
      ensure(
        assignments.every((item) => projectIds.includes(item.project_id)),
        409,
        "Lepaskan penugasan sebelum menghapus cakupan proyek.",
      );
    }
    const values = {
      name: input.name,
      email: input.email,
      role_id: role.id,
      is_active: input.active,
      ...(input.phone !== undefined && { phone: encrypt(input.phone) }),
      ...(password && { password_hash: password }),
    };
    const invalidate =
      previous &&
      (password ||
        previous.role_id !== role.id ||
        previous.email !== input.email ||
        !input.active);
    if (invalidate)
      Object.assign(values, {
        otp_code_hash: null,
        otp_expires_at: null,
        otp_attempts: 0,
      });
    const user = previous
      ? await previous.update(values, { transaction })
      : await m.users.create(values, { transaction });
    if (invalidate)
      await m.sessions.destroy({ where: { user_id: user.id }, transaction });
    await m.project_members.destroy({
      where: { user_id: user.id },
      transaction,
    });
    await m.project_members.bulkCreate(
      projectIds.map((projectId) => ({
        user_id: user.id,
        project_id: projectId,
      })),
      { transaction },
    );
    if (role.code === "buyer")
      await m.buyers.findOrCreate({ where: { user_id: user.id }, transaction });
    user.role = role;
    user.projects = projects;
    await audit(
      req,
      previous ? "update" : "create",
      "user",
      user,
      transaction,
      before,
      auditUser(user),
    );
    return publicUser(user);
  });
  return send(res, output, { status: method === "post" ? 201 : 200 });
}

module.exports = { listRoles, listUsers, getUser, writeUser };
