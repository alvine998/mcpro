const { models: m } = require('../models');
const { ensure, like, match, range } = require('./http');
const { audit, canInspect, findUnit } = require('./access');
const { defaultTemplateId } = require('./default-template');
const dto = require('./dto');

const unitFilterWhere = query => ({
  ...(query.projectId && { project_id: query.projectId }), ...(query.clusterId && { cluster_block_id: query.clusterId }),
  ...(query.unitId && { id: query.unitId }), ...(query.supervisorId && { supervisor_id: query.supervisorId }),
  ...((query.scheduleStatus || query.status) && ((query.scheduleStatus || query.status) === 'not_started'
    ? { overall_progress: 0, schedule_status: 'on_track' } : { schedule_status: query.scheduleStatus || query.status })),
  ...((query.contractor || query.contractorName) && { contractor_name: like(query.contractor || query.contractorName) }),
  ...((query.dateFrom || query.dateTo || query.from || query.to) && { estimated_handover: range(query.dateFrom || query.from, query.dateTo || query.to) }),
  ...match(query, ['code', 'contractor_name']),
});

async function findProjectOrThrow(projectId, transaction, lock = false) {
  const project = await m.projects.findByPk(projectId, { transaction, lock });
  ensure(project, 422, 'Proyek tidak ditemukan.');
  return project;
}

function ensureCoordinatePair(value) {
  ensure((value.latitude == null) === (value.longitude == null), 422, 'Isi kedua koordinat atau kosongkan keduanya.');
}

async function getUnitDetails(req, unitId) {
  const row = await findUnit(req, unitId, { include: dto.unitIncludes });
  const proposals = canInspect(req) ? await m.progress_updates.findAll({
    where: { unit_id: row.id, approval_status: ['pending_pm', 'revision'] },
    order: [['created_at', 'DESC'], ['id', 'DESC']],
    include: [{ association: 'approvals' }],
  }) : [];
  const latest = proposals.filter(item => item.base_version === row.milestones.find(stage => stage.id === item.milestone_id)?.approved_version);
  return dto.unit(row, req, latest);
}

async function unitValues(input, transaction) {
  ensureCoordinatePair(input);
  const [cluster, type] = await Promise.all([
    m.cluster_blocks.findOne({ where: { id: input.clusterId, project_id: input.projectId }, transaction }),
    m.unit_types.findOne({ where: { id: input.unitTypeId, project_id: input.projectId }, transaction }),
  ]);
  ensure(cluster && type, 422, 'Cluster dan tipe unit harus berasal dari proyek yang sama.');
  return {
    code: input.code, project_id: input.projectId, cluster_block_id: input.clusterId, unit_type_id: input.unitTypeId,
    ...(input.estimatedHandover !== undefined && { estimated_handover: input.estimatedHandover }),
    ...(input.saleType !== undefined && { sale_type: input.saleType }),
    ...(input.latitude !== undefined && { latitude: input.latitude, longitude: input.longitude }),
  };
}

async function createUnitRecord(req, input, transaction) {
  await findProjectOrThrow(input.projectId, transaction, true);
  const values = await unitValues(input, transaction);
  const template = input.templateId ? await m.milestone_templates.findByPk(input.templateId, { include: ['items'], transaction })
    : await m.milestone_templates.findOne({
      where: { project_id: input.projectId, unit_type_id: input.unitTypeId },
      include: ['items'], order: [['created_at', 'ASC']], transaction,
    }) || await m.milestone_templates.findByPk(defaultTemplateId, { include: ['items'], transaction });
  ensure(template?.items.length && (template.is_default || (template.project_id === input.projectId && template.unit_type_id === input.unitTypeId)), 422, 'Template tidak tersedia untuk tipe unit ini.');
  const unit = await m.units.create(values, { transaction });
  await m.milestones.bulkCreate(template.items.map(item => ({
    unit_id: unit.id, order_no: item.order_no, name: item.name, weight_percent: item.weight_percent, sub_items_json: item.sub_items_json,
  })), { transaction });
  await m.projects.increment('total_units', { where: { id: input.projectId }, transaction });
  await audit(req, 'create', 'unit', unit, transaction, null, values);
  return unit;
}

module.exports = { unitFilterWhere, findProjectOrThrow, ensureCoordinatePair, getUnitDetails, unitValues, createUnitRecord };
