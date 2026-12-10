const { randomUUID } = require('node:crypto');
const { models: m } = require('../models');
const { ensure, today } = require('./http');
const { audit, findUnit, projectAccess, unitWhere } = require('./access');
const { idempotent } = require('./idempotency');
const { reportBody, defectBody } = require('../validators/field');

async function syncReport(req, payload, key) {
  const input = { ...reportBody.parse(payload), clientOfflineId: key };
  return idempotent(req.actor.id, key, 'daily_report', input, async transaction => {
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
  return idempotent(req.actor.id, key, 'defect_log', { ...input, contentHash }, async transaction => {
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

module.exports = { syncReport, syncDefect };
