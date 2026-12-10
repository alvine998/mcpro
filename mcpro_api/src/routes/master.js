const { randomUUID } = require('node:crypto');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const ExcelJS = require('exceljs');
const { Readable } = require('node:stream');
const { validateWorkbook } = require('../services/spreadsheets');
const { db, models: m } = require('../models');
const {
  z, Op, id, date, timezone, roles, line, note, ensure, ApiError, filters, page, list, send, match, order, like, range,
} = require('../services/http');
const { audit, allow, canInspect, findUnit, projectWhere, unitWhere, projectAccess } = require('../services/access');
const { encrypt } = require('../services/crypto');
const { phone, email } = require('./auth');
const dto = require('../services/dto');
const { defaultTemplateId } = require('../services/default-template');
const { scheduleFor } = require('../services/schedule');
const { channels, notify } = require('../services/delivery');

const admin = [allow('admin')];
const adminPM = [allow('admin', 'pm')];
const nullableId = z.union([id, z.literal('').transform(() => null), z.null()]);
const point = {
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
};
const textOptional = (max = 160) => z.string().trim().max(max).nullable().optional();
const projectBody = z.object({ code: line(60), name: line(), address: line(255), timezone: timezone.default('Asia/Jakarta'), ...point });
const clusterBody = z.object({ projectId: id, clusterName: line(100), blockName: line(100), siteplanSvgRef: textOptional(500) });
const typeBody = z.object({ projectId: id, name: line(100), landAreaM2: z.number().positive().max(1e7), buildingAreaM2: z.number().positive().max(1e7), specs: note.optional() });
const unitBody = z.object({
  code: line(60), projectId: id, clusterId: id, unitTypeId: id, templateId: nullableId.optional(),
  estimatedHandover: date.nullable().optional(), saleType: z.enum(['cash', 'kpr', 'inhouse', 'available']).optional(), ...point,
});
const templateIdentity = z.object({ projectId: id, unitTypeId: id, name: line() });
const templateBody = templateIdentity.extend({
  items: z.array(z.object({ name: line(), weightPercent: z.number().positive().max(100).multipleOf(0.01), checklist: z.array(line()).max(80) }))
    .min(1).max(50).refine(items => items.reduce((sum, item) => sum + Math.round(item.weightPercent * 100), 0) === 10000, 'Total bobot harus 100%.'),
});
const userBody = z.object({
  name: line(), email, phone: phone.optional(), role: roles, projectIds: z.array(id).max(100).default([]),
  active: z.boolean().default(true), password: z.string().min(12).max(72).refine(value => Buffer.byteLength(value) <= 72).optional(),
});
const unitFilters = filters.extend({
  status: z.enum(['on_track', 'delayed', 'completed', 'not_started']).optional(),
  scheduleStatus: z.enum(['on_track', 'delayed', 'completed', 'not_started']).optional(),
  supervisorId: id.optional(), supervisorName: textOptional(), contractor: textOptional(), contractorName: textOptional(),
  blockName: textOptional(100), clusterName: textOptional(100), role: roles.optional(),
});
const unitOrders = { code: 'code', overallProgress: 'overall_progress', plannedProgress: 'planned_progress',
  lastUpdatedAt: 'last_progress_at', delayDays: 'delay_days', estimatedHandover: 'estimated_handover', scheduleStatus: 'schedule_status' };
const unitFilterWhere = query => ({
  ...(query.projectId && { project_id: query.projectId }), ...(query.clusterId && { cluster_block_id: query.clusterId }),
  ...(query.unitId && { id: query.unitId }), ...(query.supervisorId && { supervisor_id: query.supervisorId }),
  ...((query.scheduleStatus || query.status) && ((query.scheduleStatus || query.status) === 'not_started'
    ? { overall_progress: 0, schedule_status: 'on_track' } : { schedule_status: query.scheduleStatus || query.status })),
  ...((query.contractor || query.contractorName) && { contractor_name: like(query.contractor || query.contractorName) }),
  ...((query.dateFrom || query.dateTo || query.from || query.to) && { estimated_handover: range(query.dateFrom || query.from, query.dateTo || query.to) }),
  ...match(query, ['code', 'contractor_name']),
});
async function scopedMaster(req, name, query = {}) {
  if (name === 'projects') return projectWhere(req, { ...(query.projectId && { id: query.projectId }), ...match(query, ['code', 'name']) });
  const field = name === 'clusters' ? 'cluster_block_id' : 'unit_type_id';
  const rows = req.scope.units ? await m.units.findAll({
    where: unitWhere(req, query.projectId ? { project_id: query.projectId } : {}),
    attributes: [field], group: [field], raw: true,
  }) : null;
  return { [Op.and]: [
    req.scope.projects ? { project_id: req.scope.projects } : {}, query.projectId ? { project_id: query.projectId } : {},
    rows ? { id: rows.map(row => row[field]) } : {},
    match(query, name === 'clusters' ? ['cluster_name', 'block_name'] : ['name']),
  ] };
}
async function projectExists(projectId, transaction, lock = false) {
  const project = await m.projects.findByPk(projectId, { transaction, lock });
  ensure(project, 422, 'Proyek tidak ditemukan.');
  return project;
}
function paired(value) {
  ensure((value.latitude == null) === (value.longitude == null), 422, 'Isi kedua koordinat atau kosongkan keduanya.');
}
async function fetchUnit(req, unitId) {
  const row = await findUnit(req, unitId, { include: dto.unitIncludes });
  const proposals = canInspect(req) ? await m.progress_updates.findAll({
    where: { unit_id: row.id, approval_status: ['pending_pm', 'revision'] },
    order: [['created_at', 'DESC'], ['id', 'DESC']],
    include: [{ association: 'approvals' }],
  }) : [];
  const latest = proposals.filter(item => item.base_version === row.milestones.find(stage => stage.id === item.milestone_id)?.approved_version);
  return dto.unit(row, req, latest);
}
function templateDto(template) {
  return {
    id: template.id, projectId: template.project_id, unitTypeId: template.unit_type_id, name: template.name,
    isDefault: template.is_default, items: (template.items || []).slice().sort((a, b) => a.order_no - b.order_no).map(item => ({
      id: item.id, order: item.order_no, name: item.name, weightPercent: item.weight_percent,
      checklist: (item.sub_items_json || []).map(sub => sub.title),
    })),
  };
}
async function unitValues(input, transaction) {
  paired(input);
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
async function createUnit(req, input, transaction) {
  await projectExists(input.projectId, transaction, true);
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
function publicUser(row) {
  return dto.profile(row, (row.projects || []).map(project => project.id));
}
function auditUser(row) {
  const record = publicUser(row);
  delete record.email;
  delete record.phone;
  return record;
}

function masterRoutes(route) {
  for (const [name, model, schema, serialize, map, ordering] of [
    ['projects', m.projects, projectBody, dto.project, value => value, { code: 'code', name: 'name' }],
    ['clusters', m.cluster_blocks, clusterBody, dto.cluster, value => ({
      project_id: value.projectId, cluster_name: value.clusterName, block_name: value.blockName,
      siteplan_svg_ref: value.siteplanSvgRef,
    }), { clusterName: 'cluster_name', blockName: 'block_name' }],
    ['unit-types', m.unit_types, typeBody, dto.unitType, value => ({
      project_id: value.projectId, name: value.name, land_area_m2: value.landAreaM2,
      building_area_m2: value.buildingAreaM2, specs_json: value.specs,
    }), { name: 'name', landAreaM2: 'land_area_m2' }],
  ]) {
    const entity = { projects: 'project', clusters: 'cluster', 'unit-types': 'unit_type' }[name];
    route('get', '/' + name, { summary: 'Daftar ' + name, query: filters }, async (req, res) => {
      const result = await model.findAndCountAll({ where: await scopedMaster(req, name, req.queryInput), ...page(req.queryInput),
        order: order(req.queryInput, ordering, [[Object.values(ordering)[0], 'ASC'], ['id', 'ASC']]) });
      return list(res, result.rows, result.count, req.queryInput, serialize);
    });
    route('get', '/' + name + '/:id', { summary: 'Detail ' + name }, async (req, res) => {
      const row = await model.findOne({ where: { [Op.and]: [{ id: req.params.id }, await scopedMaster(req, name)] } });
      ensure(row, 404, 'Data tidak ditemukan.');
      return send(res, serialize(row));
    });
    for (const method of ['post', 'put', 'delete']) {
      route(method, '/' + name + (method === 'post' ? '' : '/:id'), {
        summary: method.toUpperCase() + ' ' + name, middleware: admin, ...(method !== 'delete' && { input: schema }),
      }, async (req, res) => {
        const output = await db.transaction(async transaction => {
          const row = req.params.id ? await model.findByPk(req.params.id, { lock: true, transaction }) : null;
          if (req.params.id) ensure(row, 404, 'Data tidak ditemukan.');
          const before = row ? serialize(row) : null;
          if (method === 'delete') {
            await row.destroy({ transaction });
            await audit(req, 'delete', entity, row, transaction, before);
            return { id: row.id, deleted: true };
          }
          if (name === 'projects') paired(req.input);
          else {
            await projectExists(req.input.projectId, transaction, true);
            ensure(!row || row.project_id === req.input.projectId, 409, 'Proyek data yang sudah dibuat tidak dapat dipindahkan.');
          }
          const values = map(req.input);
          const next = row ? await row.update(values, { transaction }) : await model.create(values, { transaction });
          const after = serialize(next);
          await audit(req, row ? 'update' : 'create', entity, next, transaction, before, after);
          return after;
        });
        return send(res, output, { status: method === 'post' ? 201 : 200 });
      });
    }
  }

  route('get', '/units', { summary: 'Daftar unit sesuai cakupan akun', query: unitFilters }, async (req, res) => {
    const query = req.queryInput;
    const include = dto.unitIncludes.map(item => {
      if (item === 'cluster' && (query.blockName || query.clusterName)) {
        return { association: 'cluster', required: true, where: {
          ...(query.blockName && { block_name: query.blockName }), ...(query.clusterName && { cluster_name: query.clusterName }),
        } };
      }
      if (item.association === 'supervisor' && query.supervisorName) return { ...item, required: true, where: { name: like(query.supervisorName) } };
      return item;
    });
    const result = await m.units.findAndCountAll({
      where: unitWhere(req, unitFilterWhere(query)), include, distinct: true,
      ...page(query), order: order(query, unitOrders, [['code', 'ASC'], ['id', 'ASC']]),
    });
    return list(res, result.rows, result.count, query, row => dto.unit(row, req));
  });
  route('get', '/units/:id', { summary: 'Detail unit dan milestone' }, async (req, res) => send(res, await fetchUnit(req, req.params.id)));
  route('post', '/units', { summary: 'Buat unit dan terapkan template', middleware: admin, input: unitBody }, async (req, res) => {
    const row = await db.transaction(transaction => createUnit(req, req.input, transaction));
    return send(res, await fetchUnit(req, row.id), { status: 201 });
  });
  route('put', '/units/:id', { summary: 'Ubah master unit', middleware: admin, input: unitBody }, async (req, res) => {
    await db.transaction(async transaction => {
      await projectExists(req.input.projectId, transaction, true);
      const row = await findUnit(req, req.params.id, { lock: true, transaction });
      ensure(row.project_id === req.input.projectId && row.unit_type_id === req.input.unitTypeId && !req.input.templateId, 409,
        'Proyek, tipe, dan template unit yang sudah memiliki milestone tidak dapat diganti.');
      const before = row.toJSON();
      await row.update(await unitValues(req.input, transaction), { transaction });
      await audit(req, 'update', 'unit', row, transaction, before, row.toJSON());
    });
    return send(res, await fetchUnit(req, req.params.id));
  });
  route('delete', '/units/:id', { summary: 'Hapus unit yang belum memiliki transaksi', middleware: admin }, async (req, res) => {
    const current = await findUnit(req, req.params.id);
    await db.transaction(async transaction => {
      await projectExists(current.project_id, transaction, true);
      const row = await findUnit(req, req.params.id, { lock: true, transaction });
      await row.destroy({ transaction });
      await m.projects.decrement('total_units', { where: { id: row.project_id }, transaction });
      await audit(req, 'delete', 'unit', row, transaction, row.toJSON());
    });
    return send(res, { id: req.params.id, deleted: true });
  });

  userRoutes(route);
  templateRoutes(route);
  assignmentRoutes(route);
  importRoutes(route);
}

function userRoutes(route) {
  const userFilters = filters.extend({ role: roles.optional(), active: z.enum(['true', 'false']).optional() });
  const rolesRead = [allow('admin', 'pm')];
  route('get', '/roles', { summary: 'Daftar peran pengguna', middleware: admin }, async (req, res) => send(res,
    (await m.roles.findAll({ order: [['code', 'ASC']] })).map(row => ({ id: row.id, code: row.code, name: row.name }))));
  route('get', '/users', { summary: 'Daftar pengguna', middleware: rolesRead, query: userFilters }, async (req, res) => {
    const query = req.queryInput;
    const role = req.actor.role.code;
    if (role === 'pm') ensure(query.projectId && query.role === 'field_supervisor', 403, 'Pilih proyek dan peran pengawas.');
    if (query.projectId) projectAccess(req, query.projectId);
    const members = query.projectId ? await m.project_members.findAll({ where: { project_id: query.projectId }, raw: true }) : null;
    const result = await m.users.findAndCountAll({
      where: {
        ...(members && { id: members.map(item => item.user_id) }),
        ...(query.active && { is_active: query.active === 'true' }),
        ...match(query, ['name', 'email']),
      },
      include: [{ association: 'role', required: true, ...(query.role && { where: { code: query.role } }) }, { association: 'projects', through: { attributes: [] } }],
      ...page(query), distinct: true, order: order(query, { name: 'name', email: 'email' }, [['name', 'ASC'], ['id', 'ASC']]),
    });
    return list(res, result.rows, result.count, query, row => role === 'admin' ? publicUser(row) : { id: row.id, name: row.name, role: row.role.code });
  });
  route('get', '/users/:id', { summary: 'Detail akun pengguna', middleware: admin }, async (req, res) => {
    const row = await m.users.findByPk(req.params.id, { include: ['role', 'projects'] });
    ensure(row, 404, 'Pengguna tidak ditemukan.');
    return send(res, publicUser(row));
  });
  for (const method of ['post', 'put', 'delete']) {
    route(method, '/users' + (method === 'post' ? '' : '/:id'), {
      summary: method === 'delete' ? 'Nonaktifkan pengguna dan cabut sesi' : 'Simpan pengguna dan akses proyek',
      middleware: admin, ...(method !== 'delete' && { input: userBody }),
    }, async (req, res) => {
      const input = req.input;
      const password = input?.password ? await bcrypt.hash(input.password, 12) : undefined;
      const output = await db.transaction(async transaction => {
        const previous = req.params.id ? await m.users.findByPk(req.params.id, { lock: true, transaction }) : null;
        if (req.params.id) ensure(previous, 404, 'Pengguna tidak ditemukan.');
        if (previous) {
          previous.role = await m.roles.findByPk(previous.role_id, { transaction });
          previous.projects = await previous.getProjects({ transaction });
        }
        const before = previous ? auditUser(previous) : null;
        if (method === 'delete') {
          ensure(previous.id !== req.actor.id, 409, 'Akun sendiri tidak dapat dinonaktifkan.');
          await previous.update({ is_active: false, otp_code_hash: null, otp_expires_at: null }, { transaction });
          await m.sessions.destroy({ where: { user_id: previous.id }, transaction });
          await audit(req, 'deactivate', 'user', previous, transaction, before, auditUser(previous));
          return publicUser(previous);
        }
        ensure(previous?.id !== req.actor.id || (input.role === 'admin' && input.active), 409, 'Peran dan status admin sendiri tidak dapat diubah.');
        const role = await m.roles.findOne({ where: { code: input.role }, transaction });
        ensure(role, 422, 'Jalankan seed peran terlebih dahulu.');
        const projectIds = [...new Set(input.projectIds)];
        const projects = await m.projects.findAll({ where: { id: projectIds }, transaction });
        ensure(projects.length === projectIds.length, 422, 'Cakupan proyek tidak valid.');
        if (previous && previous.role_id !== role.id) {
          const buyer = await m.buyers.findOne({ where: { user_id: previous.id }, transaction });
          const assigned = await m.units.count({ where: { [Op.or]: [{ supervisor_id: previous.id }, { marketing_id: previous.id }] }, transaction });
          const linked = buyer ? await m.unit_buyers.count({ where: { buyer_id: buyer.id }, transaction }) : 0;
          ensure(!assigned && !linked, 409, 'Lepaskan penugasan unit sebelum mengubah peran.');
        }
        if (previous && ['field_supervisor', 'marketing'].includes(input.role)) {
          const field = input.role === 'field_supervisor' ? 'supervisor_id' : 'marketing_id';
          const assignments = await m.units.findAll({ where: { [field]: previous.id }, attributes: ['project_id'], transaction });
          ensure(assignments.every(item => projectIds.includes(item.project_id)), 409, 'Lepaskan penugasan sebelum menghapus cakupan proyek.');
        }
        const values = {
          name: input.name, email: input.email, role_id: role.id, is_active: input.active,
          ...(input.phone !== undefined && { phone: encrypt(input.phone) }), ...(password && { password_hash: password }),
        };
        const invalidate = previous && (password || previous.role_id !== role.id || previous.email !== input.email || !input.active);
        if (invalidate) Object.assign(values, { otp_code_hash: null, otp_expires_at: null, otp_attempts: 0 });
        const user = previous ? await previous.update(values, { transaction }) : await m.users.create(values, { transaction });
        if (invalidate) await m.sessions.destroy({ where: { user_id: user.id }, transaction });
        await m.project_members.destroy({ where: { user_id: user.id }, transaction });
        await m.project_members.bulkCreate(projectIds.map(projectId => ({ user_id: user.id, project_id: projectId })), { transaction });
        if (role.code === 'buyer') await m.buyers.findOrCreate({ where: { user_id: user.id }, transaction });
        user.role = role;
        user.projects = projects;
        await audit(req, previous ? 'update' : 'create', 'user', user, transaction, before, auditUser(user));
        return publicUser(user);
      });
      return send(res, output, { status: method === 'post' ? 201 : 200 });
    });
  }
}

function templateRoutes(route) {
  const name = '/milestone-templates';
  const querySchema = filters.extend({ unitTypeId: id.optional() });
  const include = [{ association: 'items', separate: true, order: [['order_no', 'ASC']] }];
  route('get', name, { summary: 'Daftar template milestone', middleware: adminPM, query: querySchema }, async (req, res) => {
    const query = req.queryInput;
    const result = await m.milestone_templates.findAndCountAll({
      where: { [Op.and]: [
        { [Op.or]: [{ is_default: true }, {
          ...(req.scope.projects && { project_id: req.scope.projects }), ...((query.projectId || query.unitTypeId) && {
            [Op.and]: [query.projectId ? { project_id: query.projectId } : {}, query.unitTypeId ? { unit_type_id: query.unitTypeId } : {}],
          }),
        }] }, match(query, ['name']),
      ] }, include, ...page(query), order: order(query, { name: 'name' }, [['is_default', 'DESC'], ['name', 'ASC'], ['id', 'ASC']]),
    });
    return list(res, result.rows, result.count, query, templateDto);
  });
  route('get', name + '/:id', { summary: 'Detail template milestone', middleware: adminPM }, async (req, res) => {
    const item = await m.milestone_templates.findByPk(req.params.id, { include });
    ensure(item, 404, 'Template tidak ditemukan.');
    if (!item.is_default) projectAccess(req, item.project_id);
    return send(res, templateDto(item));
  });
  for (const [method, suffix, input] of [['post', '', templateBody], ['put', '/:id', templateBody], ['delete', '/:id'], ['post', '/:id/duplicate', templateIdentity]]) {
    route(method, name + suffix, { summary: suffix.endsWith('duplicate') ? 'Duplikasi template' : method.toUpperCase() + ' template', middleware: admin, ...(input && { input }) }, async (req, res) => {
      const result = await db.transaction(async transaction => {
        const source = req.params.id ? await m.milestone_templates.findByPk(req.params.id, { include, transaction, lock: true }) : null;
        if (req.params.id) ensure(source, 404, 'Template tidak ditemukan.');
        const duplicate = suffix.endsWith('duplicate');
        if (source?.is_default && !duplicate) throw new ApiError(409, 'Duplikasi template standar sebelum mengubahnya.');
        const before = source ? templateDto(source) : null;
        if (method === 'delete') {
          await source.destroy({ transaction });
          await audit(req, 'delete', 'milestone_template', source, transaction, before);
          return { id: source.id, deleted: true };
        }
        const value = req.input;
        await projectExists(value.projectId, transaction, true);
        const type = await m.unit_types.findOne({ where: { id: value.unitTypeId, project_id: value.projectId }, transaction });
        ensure(type, 422, 'Tipe unit tidak sesuai proyek.');
        const values = { name: value.name, project_id: value.projectId, unit_type_id: value.unitTypeId };
        const saved = method === 'put' ? await source.update(values, { transaction }) : await m.milestone_templates.create(values, { transaction });
        if (method === 'put') await m.milestone_template_items.destroy({ where: { template_id: saved.id }, transaction });
        const items = duplicate ? before.items : value.items;
        saved.items = await m.milestone_template_items.bulkCreate(items.map((item, index) => ({
          template_id: saved.id, name: item.name, order_no: index + 1, weight_percent: item.weightPercent,
          sub_items_json: item.checklist.map(title => ({ id: randomUUID(), title, completed: false })),
        })), { transaction });
        const after = templateDto(saved);
        await audit(req, duplicate ? 'duplicate' : method === 'put' ? 'update' : 'create', 'milestone_template', saved, transaction, before, after);
        return after;
      });
      return send(res, result, { status: method === 'post' ? 201 : 200 });
    });
  }
}

const assignInput = z.object({
  supervisorId: nullableId.optional(), contractorName: textOptional(), marketingId: nullableId.optional(),
  buyerIds: z.array(id).max(100).optional(), inviteChannel: z.enum(['email', 'whatsapp', '']).optional(),
});
async function scopedStaff(userId, projectId, role, transaction) {
  const user = await m.users.findOne({
    where: { id: userId, is_active: true }, include: [{ association: 'role', required: true, where: { code: role } }],
    transaction, lock: true,
  });
  ensure(user, 422, 'Akun petugas tidak valid.');
  const member = await m.project_members.findOne({ where: { user_id: userId, project_id: projectId }, transaction });
  ensure(member, 422, 'Petugas belum diberi akses proyek ini.');
}
async function assign(req, units, value, transaction) {
  const projectId = units[0].project_id;
  const changes = {};
  if (value.supervisorId !== undefined) {
    if (value.supervisorId) await scopedStaff(value.supervisorId, projectId, 'field_supervisor', transaction);
    changes.supervisor_id = value.supervisorId;
  }
  if (value.marketingId !== undefined) {
    if (value.marketingId) await scopedStaff(value.marketingId, projectId, 'marketing', transaction);
    changes.marketing_id = value.marketingId;
  }
  if (value.contractorName !== undefined) changes.contractor_name = value.contractorName;
  if (value.buyerIds !== undefined) ensure(req.actor.role.code === 'admin' && units.length === 1, 403, 'Mapping buyer memerlukan Admin dan satu unit.');
  if (value.inviteChannel) ensure(value.buyerIds && channels().includes(value.inviteChannel), 422, 'Kanal undangan belum tersedia.');
  for (const unit of units) {
    const before = { supervisorId: unit.supervisor_id, marketingId: unit.marketing_id, contractorName: unit.contractor_name };
    const after = { ...before };
    if (value.buyerIds !== undefined) {
      const ids = [...new Set(value.buyerIds)];
      const buyers = await m.buyers.findAll({
        where: { user_id: ids },
        include: [{ association: 'user', required: true, where: { is_active: true }, include: [{ association: 'role', required: true, where: { code: 'buyer' } }] }],
        transaction, lock: true,
      });
      ensure(buyers.length === ids.length, 422, 'Satu atau beberapa akun buyer tidak valid.');
      const current = await m.unit_buyers.findAll({ where: { unit_id: unit.id }, include: [], transaction });
      const oldIds = current.map(item => item.buyer_id);
      before.buyerIds = (await m.buyers.findAll({ where: { id: oldIds }, transaction })).map(buyer => buyer.user_id);
      after.buyerIds = ids;
      if (value.inviteChannel === 'whatsapp') ensure(buyers.filter(buyer => !oldIds.includes(buyer.id))
        .every(buyer => buyer.user.wa_notif && buyer.user.consent_at && buyer.user.phone), 422, 'Buyer baru harus menyetujui notifikasi WhatsApp.');
      await m.unit_buyers.destroy({ where: { unit_id: unit.id, buyer_id: { [Op.notIn]: buyers.map(row => row.id) } }, transaction });
      if (!buyers.length) await m.unit_buyers.destroy({ where: { unit_id: unit.id }, transaction });
      const additions = buyers.filter(buyer => !oldIds.includes(buyer.id));
      await m.unit_buyers.bulkCreate(additions.map(buyer => ({ unit_id: unit.id, buyer_id: buyer.id })), { transaction });
      if (value.inviteChannel && additions.length) await notify(additions.map(row => row.user_id), {
        key: 'invite:' + randomUUID(), category: 'announcement', title: 'Undangan Midland Build Tracker',
        body: 'Unit ' + unit.code + ' telah ditautkan ke akun Anda. Masuk dengan email terdaftar.',
        unitId: unit.id, projectId, channels: ['in_app', value.inviteChannel],
      }, transaction);
    }
    await unit.update(changes, { transaction });
    Object.assign(after, { supervisorId: unit.supervisor_id, marketingId: unit.marketing_id, contractorName: unit.contractor_name });
    await audit(req, 'assign', 'unit', unit, transaction, before, after);
  }
}
function assignmentRoutes(route) {
  route('post', '/units/:id/assign', { summary: 'Atur petugas, kontraktor dan buyer unit', input: assignInput, middleware: adminPM }, async (req, res) => {
    await db.transaction(async transaction => {
      const unit = await findUnit(req, req.params.id, { lock: true, transaction });
      await assign(req, [unit], req.input, transaction);
    });
    return send(res, await fetchUnit(req, req.params.id));
  });
  route('post', '/units/assignments', {
    summary: 'Tetapkan pengawas dan kontraktor per blok', input: assignInput.omit({ buyerIds: true, inviteChannel: true }).extend({ clusterId: id }), middleware: adminPM,
  }, async (req, res) => {
    const count = await db.transaction(async transaction => {
      const rows = await m.units.findAll({ where: unitWhere(req, { cluster_block_id: req.input.clusterId }), lock: true, transaction, order: [['id', 'ASC']] });
      ensure(rows.length, 404, 'Blok tidak memiliki unit yang dapat diakses.');
      await assign(req, rows, req.input, transaction);
      return rows.length;
    });
    return send(res, { updated: count });
  });
  const baseline = z.object({ unitId: id.optional(), clusterId: id.optional(), milestoneOrder: z.number().int().min(1).max(50),
    plannedStart: date, plannedEnd: date }).refine(value => Boolean(value.unitId) !== Boolean(value.clusterId) && value.plannedStart <= value.plannedEnd, 'Pilih satu target dan rentang tanggal yang valid.');
  route('post', '/baseline-schedules', { summary: 'Simpan baseline milestone per unit/blok', input: baseline, middleware: adminPM }, async (req, res) => {
    const value = req.input;
    const count = await db.transaction(async transaction => {
      const rows = await m.units.findAll({
        where: unitWhere(req, value.unitId ? { id: value.unitId } : { cluster_block_id: value.clusterId }),
        lock: true, transaction, order: [['id', 'ASC']],
      });
      ensure(rows.length, 404, 'Unit tidak ditemukan.');
      const project = await projectExists(rows[0].project_id, transaction);
      for (const unit of rows) {
        const stages = await m.milestones.findAll({ where: { unit_id: unit.id }, transaction });
        const stage = stages.find(item => item.order_no === value.milestoneOrder);
        ensure(stage, 422, 'Milestone tidak ditemukan pada unit ' + unit.code + '.');
        const before = { plannedStart: stage.planned_start, plannedEnd: stage.planned_end, milestoneId: stage.id };
        if (before.plannedStart === value.plannedStart && before.plannedEnd === value.plannedEnd) continue;
        await m.baselines.create({ milestone_id: stage.id, changed_by: req.actor.id, planned_start: value.plannedStart, planned_end: value.plannedEnd }, { transaction });
        await stage.update({ planned_start: value.plannedStart, planned_end: value.plannedEnd }, { transaction });
        await unit.update(scheduleFor(unit, stages, project.timezone).current, { transaction });
        await audit(req, 'baseline', 'unit', unit, transaction, before,
          { milestoneId: stage.id, plannedStart: stage.planned_start, plannedEnd: stage.planned_end });
      }
      return rows.length;
    });
    return send(res, { updated: count });
  });
}
function importRoutes(route) {
  const upload = multer({ limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 2 } }).single('file');
  const schema = z.object({ projectId: id, mode: z.enum(['preview', 'commit']) });
  route('post', '/units/import', {
    summary: 'Validasi dan konfirmasi impor unit Excel/CSV', middleware: [...admin, upload], input: schema, multipart: true, file: 'file',
  }, async (req, res) => {
    ensure(req.file, 422, 'Pilih berkas Excel atau CSV.');
    const { projectId, mode } = req.input;
    const book = new ExcelJS.Workbook();
    const fileName = req.file.originalname.toLowerCase();
    let sheet;
    try {
      if (fileName.endsWith('.xlsx')) {
        await validateWorkbook(req.file.buffer);
        await book.xlsx.load(req.file.buffer);
        sheet = book.worksheets[0];
      } else if (fileName.endsWith('.csv')) {
        sheet = await book.csv.read(Readable.from([req.file.buffer]), { map: value => value });
      }
    } catch {
      throw new ApiError(422, 'Berkas impor tidak dapat dibaca.');
    }
    ensure(sheet && sheet.rowCount > 1 && sheet.rowCount <= 1001 && sheet.columnCount <= 50, 422, 'Gunakan berkas dengan 1 sampai 1.000 baris data dan maksimal 50 kolom.');
    const headers = [];
    sheet.getRow(1).eachCell((cell, column) => { headers[column] = cell.text.replace(/^\uFEFF/, '').trim().toLowerCase(); });
    for (const [oldName, expected] of [['cluster', 'clustername'], ['block', 'blockname']]) {
      if (!headers.includes(expected) && headers.includes(oldName)) headers[headers.indexOf(oldName)] = expected;
    }
    ensure(['code', 'clustername', 'blockname', 'unittype'].every(header => headers.includes(header)), 422, 'Header wajib: code, clusterName, blockName, unitType.');
    const result = await db.transaction(async transaction => {
      await projectExists(projectId, transaction, mode === 'commit');
      const [clusters, types, existing] = await Promise.all([
        m.cluster_blocks.findAll({ where: { project_id: projectId }, transaction }),
        m.unit_types.findAll({ where: { project_id: projectId }, transaction }),
        m.units.findAll({ where: { project_id: projectId }, attributes: ['code'], transaction }),
      ]);
      const normalize = value => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
      const seen = new Set(existing.map(row => normalize(row.code)));
      const rows = [];
      const valid = [];
      sheet.eachRow((record, row) => {
        if (row === 1) return;
        const value = key => record.getCell(headers.indexOf(key) > 0 ? headers.indexOf(key) : sheet.columnCount + 1).text.trim();
        const code = value('code');
        const cluster = clusters.find(item => normalize(item.cluster_name) === normalize(value('clustername')) && normalize(item.block_name) === normalize(value('blockname')));
        const type = types.find(item => normalize(item.name) === normalize(value('unittype')));
        const dateColumn = headers.indexOf('estimatedhandover');
        const dueCell = dateColumn > 0 ? record.getCell(dateColumn) : null;
        const due = dueCell?.value instanceof Date ? dueCell.value.toISOString().slice(0, 10) : value('estimatedhandover');
        const errors = [];
        if (!code || code.length > 60) errors.push('Kode unit wajib diisi, maksimal 60 karakter.');
        else if (seen.has(normalize(code))) errors.push('Kode unit sudah digunakan atau duplikat.');
        if (code) seen.add(normalize(code));
        if (!cluster) errors.push('Cluster atau blok tidak ditemukan.');
        if (!type) errors.push('Tipe unit tidak ditemukan.');
        if (due && !date.safeParse(due).success) errors.push('Tanggal estimasi harus YYYY-MM-DD.');
        const latitude = value('latitude') === '' ? null : Number(value('latitude'));
        const longitude = value('longitude') === '' ? null : Number(value('longitude'));
        if ((latitude === null) !== (longitude === null) || (latitude !== null && (!Number.isFinite(latitude) ||
          !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180))) errors.push('Koordinat tidak valid.');
        rows.push({ row, code, clusterName: value('clustername'), blockName: value('blockname'), unitType: value('unittype'), estimatedHandover: due, errors });
        if (!errors.length) valid.push({ code, projectId, clusterId: cluster.id, unitTypeId: type.id, estimatedHandover: due || null, latitude, longitude });
      });
      ensure(rows.length, 422, 'Berkas impor tidak memiliki data.');
      const report = { rows, validCount: valid.length, errorCount: rows.length - valid.length, imported: 0 };
      if (mode === 'commit' && valid.length === rows.length) {
        for (const item of valid) await createUnit(req, item, transaction);
        report.imported = valid.length;
      }
      return report;
    });
    return send(res, result, { toastType: result.errorCount ? 'warning' : 'success' });
  });
}

module.exports = { masterRoutes, fetchUnit, unitFilterWhere, unitOrders };
