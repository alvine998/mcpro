const { models: m } = require('../models');
const { Op, ensure, id } = require('./http');

const globalRoles = ['admin', 'owner'];
function allow(...roles) {
  return (req, res, next) => {
    ensure(roles.includes(req.actor.role.code), 403, 'Peran tidak diizinkan.');
    next();
  };
}
async function scope(actor) {
  const code = actor.role.code;
  if (globalRoles.includes(code)) return { projects: null, units: null };
  if (code === 'buyer') {
    const buyer = await m.buyers.findOne({ where: { user_id: actor.id } });
    const mapping = buyer ? await m.unit_buyers.findAll({ where: { buyer_id: buyer.id }, raw: true }) : [];
    const units = mapping.map(row => row.unit_id);
    const projects = await m.units.findAll({ where: { id: units }, attributes: ['project_id'], group: ['project_id'], raw: true });
    return { buyerId: buyer?.id, units, projects: projects.map(row => row.project_id) };
  }
  const membership = await m.project_members.findAll({ where: { user_id: actor.id }, raw: true });
  const projects = membership.map(row => row.project_id);
  const units = code === 'field_supervisor'
    ? (await m.units.findAll({ where: { project_id: projects, supervisor_id: actor.id }, attributes: ['id'], raw: true })).map(row => row.id)
    : null;
  return { projects, units };
}
function unitWhere(req, extra = {}) {
  return { [Op.and]: [
    ...(req.scope.projects ? [{ project_id: req.scope.projects }] : []),
    ...(req.scope.units ? [{ id: req.scope.units }] : []),
    ...(req.actor.role.code === 'field_supervisor' ? [{ supervisor_id: req.actor.id }] : []),
    extra,
  ] };
}
function projectWhere(req, extra = {}) {
  return { [Op.and]: [req.scope.projects ? { id: req.scope.projects } : {}, extra] };
}
function projectAccess(req, id) {
  ensure(req.scope.projects === null || req.scope.projects.includes(id), 404, 'Proyek tidak ditemukan.');
}
async function findUnit(req, value, options = {}) {
  const unitId = id.parse(value);
  const unit = await m.units.findOne({ ...options, where: unitWhere(req, { id: unitId }) });
  ensure(unit, 404, 'Unit tidak ditemukan.');
  return unit;
}
function unitJoin(req, extra = {}, nested = []) {
  return { association: 'unit', required: true, where: unitWhere(req, extra), include: nested };
}
const unitQueryFilter = (query = {}) => ({
  ...(query.unitId && { id: query.unitId }), ...(query.projectId && { project_id: query.projectId }),
});

function canInspect(req) {
  return ['admin', 'pm', 'owner', 'field_supervisor'].includes(req.actor.role.code);
}
async function audit(req, action, entity, row, transaction, before, after) {
  const projectId = row.project_id ?? (entity === 'project' && action !== 'delete' ? row.id : null);
  await m.audit_logs.create({
    actor_id: req.actor?.id, action, entity_name: entity, entity_id: row.id,
    project_id: projectId || null, before_json: before ?? null, after_json: after ?? null,
    ip_address: req.ip,
  }, { transaction });
}
module.exports = { allow, scope, unitWhere, projectWhere, projectAccess, findUnit, unitJoin, unitQueryFilter, canInspect, audit };
