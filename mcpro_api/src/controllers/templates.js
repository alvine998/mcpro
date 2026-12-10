const { randomUUID } = require("node:crypto");
const { db, models: m } = require("../models");
const {
  ApiError,
  Op,
  ensure,
  list,
  match,
  order,
  page,
  send,
} = require("../services/http");
const { audit, projectAccess } = require("../services/access");
const { findProjectOrThrow } = require("../services/units");

const include = [
  { association: "items", separate: true, order: [["order_no", "ASC"]] },
];

function templateDto(template) {
  return {
    id: template.id,
    projectId: template.project_id,
    unitTypeId: template.unit_type_id,
    name: template.name,
    isDefault: template.is_default,
    items: (template.items || [])
      .slice()
      .sort((a, b) => a.order_no - b.order_no)
      .map((item) => ({
        id: item.id,
        order: item.order_no,
        name: item.name,
        weightPercent: item.weight_percent,
        checklist: (item.sub_items_json || []).map((sub) => sub.title),
      })),
  };
}

async function listTemplates(req, res) {
  const query = req.queryInput;
  const result = await m.milestone_templates.findAndCountAll({
    where: {
      [Op.and]: [
        {
          [Op.or]: [
            { is_default: true },
            {
              ...(req.scope.projects && { project_id: req.scope.projects }),
              ...((query.projectId || query.unitTypeId) && {
                [Op.and]: [
                  query.projectId ? { project_id: query.projectId } : {},
                  query.unitTypeId ? { unit_type_id: query.unitTypeId } : {},
                ],
              }),
            },
          ],
        },
        match(query, ["name"]),
      ],
    },
    include,
    ...page(query),
    order: order(query, { name: "name" }, [
      ["is_default", "DESC"],
      ["name", "ASC"],
      ["id", "ASC"],
    ]),
  });
  return list(res, result.rows, result.count, query, templateDto);
}

async function getTemplate(req, res) {
  const item = await m.milestone_templates.findByPk(req.params.id, { include });
  ensure(item, 404, "Template tidak ditemukan.");
  if (!item.is_default) projectAccess(req, item.project_id);
  return send(res, templateDto(item));
}

function writeTemplate(method, duplicate) {
  return async (req, res) => {
    const result = await db.transaction(async (transaction) => {
      const source = req.params.id
        ? await m.milestone_templates.findByPk(req.params.id, {
            include,
            transaction,
            lock: true,
          })
        : null;
      if (req.params.id) ensure(source, 404, "Template tidak ditemukan.");
      if (source?.is_default && !duplicate)
        throw new ApiError(
          409,
          "Duplikasi template standar sebelum mengubahnya.",
        );
      const before = source ? templateDto(source) : null;
      if (method === "delete") {
        await source.destroy({ transaction });
        await audit(
          req,
          "delete",
          "milestone_template",
          source,
          transaction,
          before,
        );
        return { id: source.id, deleted: true };
      }
      const value = req.input;
      await findProjectOrThrow(value.projectId, transaction, true);
      const type = await m.unit_types.findOne({
        where: { id: value.unitTypeId, project_id: value.projectId },
        transaction,
      });
      ensure(type, 422, "Tipe unit tidak sesuai proyek.");
      const values = {
        name: value.name,
        project_id: value.projectId,
        unit_type_id: value.unitTypeId,
      };
      const saved =
        method === "put"
          ? await source.update(values, { transaction })
          : await m.milestone_templates.create(values, { transaction });
      if (method === "put")
        await m.milestone_template_items.destroy({
          where: { template_id: saved.id },
          transaction,
        });
      const items = duplicate ? before.items : value.items;
      saved.items = await m.milestone_template_items.bulkCreate(
        items.map((item, index) => ({
          template_id: saved.id,
          name: item.name,
          order_no: index + 1,
          weight_percent: item.weightPercent,
          sub_items_json: item.checklist.map((title) => ({
            id: randomUUID(),
            title,
            completed: false,
          })),
        })),
        { transaction },
      );
      const after = templateDto(saved);
      await audit(
        req,
        duplicate ? "duplicate" : method === "put" ? "update" : "create",
        "milestone_template",
        saved,
        transaction,
        before,
        after,
      );
      return after;
    });
    return send(res, result, { status: method === "post" ? 201 : 200 });
  };
}

module.exports = { listTemplates, getTemplate, writeTemplate };
