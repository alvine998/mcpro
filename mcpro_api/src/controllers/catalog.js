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
const { audit, projectWhere, unitWhere } = require("../services/access");
const {
  ensureCoordinatePair,
  findProjectOrThrow,
} = require("../services/units");
const dto = require("../services/dto");

const catalogResources = {
  projects: {
    model: m.projects,
    entity: "project",
    serialize: dto.project,
    map: (value) => value,
    ordering: { code: "code", name: "name" },
  },
  clusters: {
    model: m.cluster_blocks,
    entity: "cluster",
    serialize: dto.cluster,
    map: (value) => ({
      project_id: value.projectId,
      cluster_name: value.clusterName,
      block_name: value.blockName,
      siteplan_svg_ref: value.siteplanSvgRef,
    }),
    ordering: { clusterName: "cluster_name", blockName: "block_name" },
  },
  "unit-types": {
    model: m.unit_types,
    entity: "unit_type",
    serialize: dto.unitType,
    map: (value) => ({
      project_id: value.projectId,
      name: value.name,
      land_area_m2: value.landAreaM2,
      building_area_m2: value.buildingAreaM2,
      specs_json: value.specs,
    }),
    ordering: { name: "name", landAreaM2: "land_area_m2" },
  },
};

async function scopedMaster(req, name, query = {}) {
  if (name === "projects")
    return projectWhere(req, {
      ...(query.projectId && { id: query.projectId }),
      ...match(query, ["code", "name"]),
    });
  const field = name === "clusters" ? "cluster_block_id" : "unit_type_id";
  const rows = req.scope.units
    ? await m.units.findAll({
        where: unitWhere(
          req,
          query.projectId ? { project_id: query.projectId } : {},
        ),
        attributes: [field],
        group: [field],
        raw: true,
      })
    : null;
  return {
    [Op.and]: [
      req.scope.projects ? { project_id: req.scope.projects } : {},
      query.projectId ? { project_id: query.projectId } : {},
      rows ? { id: rows.map((row) => row[field]) } : {},
      match(
        query,
        name === "clusters" ? ["cluster_name", "block_name"] : ["name"],
      ),
    ],
  };
}

function createCatalogHandlers(name) {
  const { model, entity, serialize, map, ordering } = catalogResources[name];

  async function listCatalog(req, res) {
    const result = await model.findAndCountAll({
      where: await scopedMaster(req, name, req.queryInput),
      ...page(req.queryInput),
      order: order(req.queryInput, ordering, [
        [Object.values(ordering)[0], "ASC"],
        ["id", "ASC"],
      ]),
    });
    return list(res, result.rows, result.count, req.queryInput, serialize);
  }

  async function getCatalog(req, res) {
    const row = await model.findOne({
      where: {
        [Op.and]: [{ id: req.params.id }, await scopedMaster(req, name)],
      },
    });
    ensure(row, 404, "Data tidak ditemukan.");
    return send(res, serialize(row));
  }

  async function writeCatalog(req, res) {
    const method = req.method.toLowerCase();
    const output = await db.transaction(async (transaction) => {
      const row = req.params.id
        ? await model.findByPk(req.params.id, { lock: true, transaction })
        : null;
      if (req.params.id) ensure(row, 404, "Data tidak ditemukan.");
      const before = row ? serialize(row) : null;
      if (method === "delete") {
        await row.destroy({ transaction });
        await audit(req, "delete", entity, row, transaction, before);
        return { id: row.id, deleted: true };
      }
      if (name === "projects") ensureCoordinatePair(req.input);
      else {
        await findProjectOrThrow(req.input.projectId, transaction, true);
        ensure(
          !row || row.project_id === req.input.projectId,
          409,
          "Proyek data yang sudah dibuat tidak dapat dipindahkan.",
        );
      }
      const values = map(req.input);
      const next = row
        ? await row.update(values, { transaction })
        : await model.create(values, { transaction });
      const after = serialize(next);
      await audit(
        req,
        row ? "update" : "create",
        entity,
        next,
        transaction,
        before,
        after,
      );
      return after;
    });
    return send(res, output, { status: method === "post" ? 201 : 200 });
  }

  return { listCatalog, getCatalog, writeCatalog };
}

module.exports = { createCatalogHandlers };
