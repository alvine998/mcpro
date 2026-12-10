const { randomUUID } = require('node:crypto');
const { db, models: m } = require('../models');
const {
  z, id, date, line, note, coordinates, Op, filters, page, list, send, ensure, today, range, match, order,
} = require('../services/http');
const { allow, unitWhere, unitJoin, projectAccess, findUnit, audit } = require('../services/access');
const { idempotent, offlineKey } = require('./progress');
const { upload, mime, stored, withFile } = require('../services/uploads');
const { digest } = require('../services/crypto');
const storage = require('../config/storage');
const dto = require('../services/dto');

const field = [allow('field_supervisor', 'pm', 'admin', 'owner')];
const write = [allow('field_supervisor')];
const reportBody = z.object({
  projectId: id, clusterId: id, reportDate: date,
  weather: z.enum(['Cerah', 'Berawan', 'Hujan Ringan', 'Hujan Deras']),
  workerCount: z.number().int().min(0).max(10000), activeUnitsCount: z.number().int().min(0).max(10000),
  obstacles: note.default(''), notes: note.default(''), clientOfflineId: offlineKey.optional(),
});
const defectBody = z.object({
  unitId: id, area: line(), description: line(5000), severity: z.enum(['minor', 'major', 'critical']),
  targetFixDate: date, reportedDate: date.optional(), coordinate: coordinates, clientOfflineId: offlineKey.optional(), attachmentId: id.optional(),
});
const reportInclude = ['project', 'cluster', { association: 'submitter', attributes: ['id', 'name'] }];
function reportDto(row) {
  return { id: row.id, projectId: row.project_id, projectName: row.project.name,
    clusterId: row.cluster_id, clusterName: row.cluster.cluster_name, reportDate: row.report_date,
    weather: row.weather, workerCount: row.worker_count, activeUnitsCount: row.active_units_count, obstacles: row.obstacles,
    notes: row.notes, submittedBy: row.submitter.name, synced: true };
}
function defectDto(row) {
  return { id: row.id, unitId: row.unit_id, unitCode: row.unit.code, area: row.area, description: row.description,
    severity: row.severity, status: row.status, reportedDate: row.reported_date ?? today(row.unit.project?.timezone, row.created_at), targetFixDate: row.target_date,
    photoUrl: row.photo_key ? dto.url('/field/defects/' + row.id + '/photo') : '', coordinate: dto.coord(row) };
}
async function syncReport(req, payload, key) {
  const input = { ...reportBody.parse(payload), clientOfflineId: key };
  return idempotent(req, key, 'daily_report', input, async transaction => {
    projectAccess(req, input.projectId);
    const cluster = await m.cluster_blocks.findOne({ where: { id: input.clusterId, project_id: input.projectId }, transaction });
    ensure(cluster, 404, 'Cluster tidak ditemukan.');
    const count = await m.units.count({ where: unitWhere(req, { project_id: input.projectId, cluster_block_id: cluster.id }), transaction });
    ensure(count > 0 && input.activeUnitsCount <= count, 422, 'Jumlah unit aktif melebihi unit yang ditugaskan atau blok tidak ditugaskan.');
    const project = await m.projects.findByPk(input.projectId, { transaction });
    ensure(input.reportDate <= today(project.timezone), 422, 'Tanggal laporan tidak boleh di masa depan.');
    const row = await m.daily_field_reports.create({
      project_id: project.id, cluster_id: cluster.id, report_date: input.reportDate, weather: input.weather,
      worker_count: input.workerCount, active_units_count: input.activeUnitsCount, obstacles: input.obstacles,
      notes: input.notes, submitted_by: req.actor.id,
    }, { transaction });
    await audit(req, 'create', 'daily_field_report', row, transaction, null, { clusterId: cluster.id, reportDate: input.reportDate });
    return { entityId: row.id, projectId: project.id };
  });
}
async function syncDefect(req, payload, key, file = null, contentHash = null) {
  const input = { ...defectBody.parse(payload), clientOfflineId: key };
  return idempotent(req, key, 'defect_log', { ...input, contentHash }, async transaction => {
    const unit = await findUnit(req, input.unitId, { transaction, lock: true });
    const project = await m.projects.findByPk(unit.project_id, { transaction });
    const day = today(project.timezone);
    const reportedDate = input.reportedDate ?? day;
    ensure(!unit.bast_signed_at && reportedDate <= day && input.targetFixDate >= reportedDate, 422, 'Tanggal perbaikan atau status unit tidak valid.');
    const attachment = input.attachmentId ? await m.media_files.findOne({
      where: { id: input.attachmentId, unit_id: unit.id, uploaded_by: req.actor.id, media_type: 'photo' }, transaction,
    }) : null;
    ensure(!input.attachmentId || attachment, 422, 'Foto defect tidak ditemukan.');
    const row = await m.tickets.create({
      unit_id: unit.id, ticket_code: 'DF-' + randomUUID().toUpperCase(), type: 'defect', area: input.area,
      description: input.description, severity: input.severity, target_date: input.targetFixDate, reported_date: reportedDate,
      photo_key: file?.key ?? attachment?.storage_key, photo_type: file?.type ?? attachment?.content_type,
      latitude: input.coordinate.latitude, longitude: input.coordinate.longitude, address_label: input.coordinate.addressLabel,
      submitted_by: req.actor.id,
    }, { transaction });
    await audit(req, 'create_defect', 'unit', unit, transaction, null, { defectId: row.id, severity: row.severity });
    return { entityId: row.id, unitId: unit.id };
  });
}
function fieldRoutes(route) {
  route('get', '/field/daily-reports', {
    summary: 'Daftar laporan harian lapangan', middleware: field, query: filters,
  }, async (req, res) => {
    const query = req.queryInput;
    const result = await m.daily_field_reports.findAndCountAll({
      where: { [Op.and]: [
        req.scope.projects ? { project_id: req.scope.projects } : {},
        req.actor.role.code === 'field_supervisor' ? { submitted_by: req.actor.id } : {},
        {
          ...(query.projectId && { project_id: query.projectId }), ...(query.clusterId && { cluster_id: query.clusterId }),
          ...((query.dateFrom || query.dateTo) && { report_date: range(query.dateFrom, query.dateTo) }),
        },
      ] },
      include: reportInclude, ...page(query), order: order(query, { reportDate: 'report_date' }, [['report_date', 'DESC'], ['id', 'DESC']]),
    });
    return list(res, result.rows, result.count, query, reportDto);
  });
  route('post', '/field/daily-reports', { summary: 'Buat laporan harian lapangan', middleware: write, input: reportBody }, async (req, res) => {
    const result = await syncReport(req, req.input, req.input.clientOfflineId);
    return send(res, reportDto(await m.daily_field_reports.findByPk(result.entityId, { include: reportInclude })), { status: result.replayed ? 200 : 201 });
  });
  const defectStatus = z.enum(['open', 'fixing', 'verified']);
  const defectQuery = filters.extend({ status: defectStatus.optional(), severity: defectBody.shape.severity.optional() });
  const defectInclude = req => unitJoin(req, {
    ...(req.queryInput?.projectId && { project_id: req.queryInput.projectId }),
    ...(req.queryInput?.unitId && { id: req.queryInput.unitId }),
  }, ['project']);
  route('get', '/field/defects', { summary: 'Daftar defect unit', middleware: field, query: defectQuery }, async (req, res) => {
    const query = req.queryInput;
    const result = await m.tickets.findAndCountAll({
      where: {
        type: 'defect', ...(query.status && { status: query.status }), ...(query.severity && { severity: query.severity }),
        ...match(query, ['area', 'description', 'ticket_code']),
      }, include: [defectInclude(req)], ...page(query),
      order: order(query, { targetFixDate: 'target_date', reportedDate: 'created_at' }, [['created_at', 'DESC'], ['id', 'DESC']]),
    });
    return list(res, result.rows, result.count, query, defectDto);
  });
  route('post', '/field/defects', {
    summary: 'Catat defect unit dengan foto opsional', middleware: [...write, upload(10)], input: defectBody, multipart: true, jsonAlso: true, file: 'file',
    decode: body => typeof body.coordinate === 'string' ? { ...body, coordinate: coordinates.parse(JSON.parse(body.coordinate)) } : body,
  }, async (req, res) => {
    await findUnit(req, req.input.unitId);
    const file = req.file ? await stored('defects', req.file.buffer, mime.picture) : null;
    const result = await withFile(file, () => syncDefect(req, req.input, req.input.clientOfflineId, file, req.file ? digest(req.file.buffer) : null));
    if (file && result.replayed) await storage.remove(file.key).catch(() => {});
    const row = await m.tickets.findByPk(result.entityId, { include: [defectInclude(req)] });
    ensure(row, 404, 'Defect tidak ditemukan.');
    return send(res, defectDto(row), { status: result.replayed ? 200 : 201 });
  });
  route('get', '/field/defects/:id/photo', { summary: 'Ambil foto defect', middleware: field, binary: true }, async (req, res) => {
    const row = await m.tickets.findOne({ where: { id: req.params.id, type: 'defect' }, include: [defectInclude(req)] });
    ensure(row?.photo_key, 404, 'Foto tidak ditemukan.');
    return storage.download(req, res, row.photo_key, row.photo_type);
  });
  route('patch', '/field/defects/:id/status', {
    summary: 'Tetapkan status defect secara eksplisit', middleware: [allow('field_supervisor', 'pm', 'admin')], input: z.object({ status: defectStatus }),
  }, async (req, res) => {
    await db.transaction(async transaction => {
      const item = await m.tickets.findOne({ where: { id: req.params.id, type: 'defect' }, include: [defectInclude(req)], transaction });
      ensure(item, 404, 'Defect tidak ditemukan.');
      const unit = await findUnit(req, item.unit_id, { lock: true, transaction });
      const row = await m.tickets.findByPk(item.id, { lock: true, transaction });
      const next = req.input.status;
      if (row.status === next) return;
      ensure(!unit.bast_signed_at, 409, 'Unit sudah diserahterimakan.');
      ensure((row.status === 'open' && next === 'fixing') || (row.status === 'fixing' && ['open', 'verified'].includes(next)) ||
        (row.status === 'verified' && next === 'open' && req.actor.role.code !== 'field_supervisor'), 409, 'Perubahan status defect tidak valid.');
      const before = row.status;
      await row.update({ status: next }, { transaction });
      await audit(req, 'defect_status', 'unit', unit, transaction, { defectId: row.id, status: before }, { defectId: row.id, status: next });
    });
    const row = await m.tickets.findByPk(req.params.id, { include: [defectInclude(req)] });
    ensure(row, 404, 'Defect tidak ditemukan.');
    return send(res, defectDto(row));
  });
}
module.exports = { fieldRoutes, syncReport, syncDefect };
