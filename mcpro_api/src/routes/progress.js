const { randomUUID } = require('node:crypto');
const { UniqueConstraintError } = require('sequelize');
const { db, models: m } = require('../models');
const { z, Op, id, date, line, note, percent, filters, page, list, send, ensure, today, order, like, ApiError } = require('../services/http');
const { allow, unitWhere, findUnit, unitJoin, audit } = require('../services/access');
const { round, scheduleFor } = require('../services/schedule');
const { notify, unitBuyers } = require('../services/delivery');
const { digest } = require('../services/crypto');
const dto = require('../services/dto');
const { fetchUnit } = require('./master');

const offlineKey = z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9_:.\-]+$/);
const progressBody = z.object({
  progressPercent: percent, notes: note.default(''), updateDate: date,
  subItemIdsCompleted: z.array(id).max(100), attachmentIds: z.array(id).max(30).default([]),
  clientOfflineId: offlineKey.optional(),
});
const progressRoles = [allow('field_supervisor')];
const decisionBody = z.object({ decision: z.enum(['approved', 'revision']), comment: note.optional() })
  .refine(value => value.decision !== 'revision' || Boolean(value.comment), 'Komentar wajib untuk revisi.');
const approvalJoin = req => [
  unitJoin(req, {}, ['project']), 'milestone', { association: 'submitter', attributes: ['id', 'name'] },
  { association: 'approvals' }, { association: 'media', separate: true, order: [['taken_at', 'ASC']], include: ['unit', 'milestone', 'uploader'] },
];

async function submitProgress(req, unitId, milestoneId, data, transaction) {
  const row = await findUnit(req, unitId, { lock: true, transaction });
  ensure(!row.bast_signed_at, 409, 'Unit sudah diserahterimakan.');
  const stage = await m.milestones.findOne({ where: { id: milestoneId, unit_id: row.id }, transaction });
  ensure(stage, 404, 'Milestone tidak ditemukan.');
  const project = await m.projects.findByPk(row.project_id, { transaction });
  ensure(data.updateDate <= today(project.timezone), 422, 'Tanggal laporan tidak boleh di masa depan.');
  ensure(data.progressPercent >= stage.progress_percent, 409, 'Progres lebih rendah dari progres terakhir yang disetujui.');
  const ids = new Set(data.subItemIdsCompleted);
  const checklist = stage.sub_items_json ?? [];
  ensure(ids.size === data.subItemIdsCompleted.length && [...ids].every(value => checklist.some(item => item.id === value)), 422, 'Checklist milestone tidak valid.');
  ensure(checklist.every(item => !item.completed || ids.has(item.id)), 409, 'Checklist yang disetujui harus tetap tercentang.');
  ensure(data.progressPercent < 100 || ids.size === checklist.length, 422, 'Selesaikan semua checklist untuk progres 100%.');
  const latest = await m.progress_history.findOne({ where: { milestone_id: stage.id }, order: [['effective_date', 'DESC']], transaction });
  ensure(!latest || data.updateDate >= latest.effective_date, 409, 'Tanggal update lebih lama daripada progres yang sudah disetujui.');
  const attachments = await m.media_files.findAll({ where: {
    id: data.attachmentIds, unit_id: row.id, milestone_id: stage.id,
    uploaded_by: req.actor.id, progress_update_id: null, approval_status: 'pending_pm',
  }, lock: true, transaction });
  ensure(attachments.length === data.attachmentIds.length, 422, 'Lampiran tidak tersedia atau tidak sesuai unit dan milestone.');
  const update = await m.progress_updates.create({
    unit_id: row.id, milestone_id: stage.id, submitted_by: req.actor.id, progress_percent: data.progressPercent,
    sub_items_json: checklist.map(item => ({
      ...item, completed: ids.has(item.id),
      ...(ids.has(item.id) && { updatedAt: item.updatedAt || data.updateDate }),
    })),
    notes: data.notes, update_date: data.updateDate, client_offline_id: data.clientOfflineId,
    previous_progress: stage.progress_percent, base_version: stage.approved_version,
  }, { transaction });
  if (attachments.length) await m.media_files.update({ progress_update_id: update.id }, {
    where: { id: attachments.map(file => file.id) }, transaction,
  });
  await audit(req, 'submit_progress', 'unit', row, transaction, null, {
    updateId: update.id, milestoneId: stage.id, progressPercent: data.progressPercent, attachmentIds: data.attachmentIds,
  });
  return { entityId: update.id, unitId: row.id, approvalStatus: update.approval_status };
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  return value;
}
async function idempotent(req, key, type, data, operation) {
  if (!key) return { ...await db.transaction(operation), replayed: false };
  const hash = digest(JSON.stringify(stable(data)));
  const where = { actor_id: req.actor.id, client_offline_id: key };
  const prior = async () => {
    const existing = await m.offline_operations.findOne({ where });
    if (!existing) return null;
    ensure(existing.operation_type === type && existing.request_hash === hash, 409, 'clientOfflineId sudah dipakai untuk operasi lain.');
    return { ...existing.result_json, replayed: true };
  };
  const existing = await prior();
  if (existing) return existing;
  try {
    return await db.transaction(async transaction => {
      const record = await m.offline_operations.create({
        ...where, operation_type: type, request_hash: hash, entity_id: randomUUID(),
      }, { transaction });
      const result = await operation(transaction);
      await record.update({ entity_id: result.entityId, result_json: result }, { transaction });
      return { ...result, replayed: false };
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      const result = await prior();
      if (result) return result;
    }
    throw error;
  }
}
function syncProgress(req, payload, key) {
  const data = { ...progressBody.parse(payload), clientOfflineId: key };
  const unitId = id.parse(payload.unitId);
  const milestoneId = id.parse(payload.milestoneId);
  return idempotent(req, key, 'progress_update', { unitId, milestoneId, ...data },
    transaction => submitProgress(req, unitId, milestoneId, data, transaction));
}
async function review(req, updateId, input) {
  const searchable = await m.progress_updates.findOne({ where: { id: updateId }, include: [unitJoin(req)] });
  ensure(searchable, 404, 'Usulan tidak ditemukan.');
  return db.transaction(async transaction => {
    const unit = await findUnit(req, searchable.unit_id, { lock: true, transaction });
    const update = await m.progress_updates.findByPk(updateId, { lock: true, transaction });
    const prior = await m.approvals.findOne({ where: { progress_update_id: update.id }, transaction });
    const comment = input.comment || '';
    if (prior) {
      ensure(prior.decision === input.decision && (prior.comment ?? '') === comment, 409, 'Usulan sudah memiliki keputusan lain.');
      return { id: update.id, unitId: unit.id, approvalStatus: prior.decision, replayed: true };
    }
    const stages = await m.milestones.findAll({ where: { unit_id: unit.id }, transaction });
    const stage = stages.find(item => item.id === update.milestone_id);
    if (input.decision === 'approved') {
      ensure(!unit.bast_signed_at && stage.approved_version === update.base_version, 409, 'Progres sudah berubah. Minta revisi atas usulan ini.');
    }
    const now = new Date();
    await m.approvals.create({
      progress_update_id: update.id, reviewed_by_pm_id: req.actor.id, decision: input.decision,
      comment, reviewed_at: now,
    }, { transaction });
    await update.update({ approval_status: input.decision }, { transaction });
    await m.media_files.update({ approval_status: input.decision }, { where: { progress_update_id: update.id }, transaction });
    const before = { progressPercent: stage.progress_percent, overallProgress: unit.overall_progress };
    if (input.decision === 'approved') {
      const progress = update.progress_percent;
      await stage.update({
        progress_percent: progress, sub_items_json: update.sub_items_json, notes: update.notes,
        status: progress === 100 ? 'completed' : progress > 0 ? 'in_progress' : 'pending',
        actual_end: progress === 100 ? stage.actual_end || update.update_date : null,
        approved_version: stage.approved_version + 1,
      }, { transaction });
      const weighted = round(stages.reduce((sum, item) => sum + item.progress_percent * item.weight_percent / 100, 0));
      const overall = stages.every(item => item.progress_percent === 100) ? 100 : Math.min(weighted, 99.99);
      const project = await m.projects.findByPk(unit.project_id, { transaction });
      const schedule = scheduleFor({ overall_progress: overall }, stages, project.timezone, now);
      await unit.update({ overall_progress: overall, last_progress_at: now, ...schedule.current }, { transaction });
      await m.progress_history.create({
        unit_id: unit.id, milestone_id: stage.id, progress_update_id: update.id, progress_percent: progress,
        overall_progress: overall, effective_date: update.update_date, approved_at: now,
      }, { transaction });
      await notify(await unitBuyers(unit.id, transaction), {
        key: 'progress:' + update.id, title: 'Progres ' + unit.code + ' diperbarui',
        body: stage.name + ' mencapai ' + progress + '%. Progres unit ' + overall + '%.',
        projectId: unit.project_id, unitId: unit.id, category: 'progress',
      }, transaction);
    } else {
      await notify([update.submitted_by], {
        key: 'revision:' + update.id, title: 'Revisi progres ' + unit.code, body: comment,
        projectId: unit.project_id, unitId: unit.id, category: 'approval',
      }, transaction);
    }
    await audit(req, input.decision === 'approved' ? 'approve_progress' : 'request_revision', 'unit', unit, transaction, before, {
      updateId: update.id, milestoneId: stage.id, progressPercent: stage.progress_percent, overallProgress: unit.overall_progress, comment,
    });
    return { id: update.id, unitId: unit.id, approvalStatus: update.approval_status, replayed: false };
  });
}
function progressRoutes(route) {
  route('post', '/units/:unitId/milestones/:milestoneId/progress', {
    summary: 'Kirim usulan progres untuk verifikasi PM', input: progressBody, middleware: progressRoles,
    example: { queuedOffline: false, approvalStatus: 'pending_pm' },
  }, async (req, res) => {
    const result = await syncProgress(req, { ...req.input, ...req.params }, req.input.clientOfflineId);
    return send(res, {
      ...result, updateId: result.entityId, unit: await fetchUnit(req, result.unitId), queuedOffline: false,
    }, { status: result.replayed ? 200 : 201, message: 'Progres dikirim ke antrian verifikasi PM.' });
  });
  const bulk = z.object({
    projectId: id, clusterId: id, stageOrder: z.number().int().min(1).max(50), progressPercent: percent, notes: note.default(''),
    updateDate: date.optional(), clientOfflineId: offlineKey.optional(),
  });
  route('post', '/units/bulk-progress', { summary: 'Kirim usulan progres per blok', input: bulk, middleware: progressRoles }, async (req, res) => {
    const input = req.input;
    const units = await m.units.findAll({ where: unitWhere(req, { project_id: input.projectId, cluster_block_id: input.clusterId }), attributes: ['id', 'code'] });
    ensure(units.length, 404, 'Tidak ada unit yang dapat diakses pada blok ini.');
    const project = await m.projects.findByPk(input.projectId);
    const day = input.updateDate || today(project.timezone);
    const results = [];
    for (const unit of units) {
      const stage = await m.milestones.findOne({ where: { unit_id: unit.id, order_no: input.stageOrder } });
      try {
        ensure(stage, 422, 'Milestone tidak tersedia.');
        const result = await syncProgress(req, {
          unitId: unit.id, milestoneId: stage.id, progressPercent: input.progressPercent, notes: input.notes,
          updateDate: day, subItemIdsCompleted: (stage.sub_items_json || []).filter(item => input.progressPercent === 100 || item.completed).map(item => item.id),
        }, input.clientOfflineId ? 'bulk:' + digest(input.clientOfflineId + ':' + unit.id) : undefined);
        results.push({ unitId: unit.id, status: 'synced', ...result });
      } catch (error) {
        results.push({ unitId: unit.id, status: 'failed', message: error instanceof ApiError ? error.message : 'Gagal menyimpan progres.' });
      }
    }
    return send(res, results, { toastType: results.some(row => row.status === 'failed') ? 'warning' : 'success' });
  });
  route('get', '/approvals/pending', { summary: 'Daftar usulan menunggu PM', query: filters, middleware: [allow('pm')] }, async (req, res) => {
    const query = req.queryInput;
    const search = query.q || query.search;
    const include = approvalJoin(req);
    include[0].where = unitWhere(req, {
      ...(query.projectId && { project_id: query.projectId }), ...(query.unitId && { id: query.unitId }),
      ...(search && { code: like(search) }),
    });
    const result = await m.progress_updates.findAndCountAll({
      where: { approval_status: 'pending_pm' }, include, subQuery: false, distinct: true,
      ...page(query), order: order(query, { updateDate: 'update_date', createdAt: 'created_at' }, [['created_at', 'ASC'], ['id', 'ASC']]),
    });
    return list(res, result.rows, result.count, query, dto.approval);
  });
  route('post', '/approvals/:updateId/decision', { summary: 'Setujui atau revisi usulan progres', input: decisionBody, middleware: [allow('pm')] }, async (req, res) => {
    return send(res, await review(req, req.params.updateId, req.input));
  });
  route('get', '/units/:id/history', { summary: 'Riwayat unit sesuai tingkat akses', query: filters }, async (req, res) => {
    const unit = await findUnit(req, req.params.id);
    const query = req.queryInput;
    if (['buyer', 'marketing', 'finance'].includes(req.actor.role.code)) {
      const result = await m.progress_history.findAndCountAll({
        where: { unit_id: unit.id }, ...page(query), order: [['approved_at', 'DESC'], ['id', 'DESC']],
      });
      return list(res, result.rows, result.count, query, row => ({
        id: row.id, entityName: 'unit', entityId: row.unit_id, projectId: unit.project_id, action: 'approve_progress',
        createdAt: row.approved_at, after: { milestoneId: row.milestone_id, progressPercent: row.progress_percent, overallProgress: row.overall_progress },
      }));
    }
    const result = await m.audit_logs.findAndCountAll({
      where: { entity_name: 'unit', entity_id: unit.id }, include: [{ association: 'actor', attributes: ['id', 'name'] }],
      ...page(query), order: [['created_at', 'DESC'], ['id', 'DESC']],
    });
    return list(res, result.rows, result.count, query, dto.auditEntry);
  });
}

const syncItem = z.object({
  clientOfflineId: offlineKey, actionType: z.enum(['progress_update', 'geotag_photo', 'daily_report', 'defect_log']),
  payload: z.record(z.string(), z.unknown()),
});
function syncRoutes(route, operations) {
  route('post', '/sync/batch', {
    summary: 'Proses operasi offline secara idempoten', input: z.object({ items: z.array(z.unknown()).min(1).max(100) }), middleware: progressRoles,
    example: [{ clientOfflineId: 'queue-10', status: 'synced', entityId: 'ba277347-9912-40d0-8182-970143c0b299', replayed: false }],
  }, async (req, res) => {
    const results = [];
    for (const [index, raw] of req.input.items.entries()) {
      try {
        const item = syncItem.parse(raw);
        const result = await operations[item.actionType](req, item.payload, item.clientOfflineId);
        results.push({ index, clientOfflineId: item.clientOfflineId, status: 'synced', ...result });
      } catch (error) {
        const expected = error instanceof ApiError || error instanceof z.ZodError;
        if (!expected) req.log?.error({ errorName: error.name, code: error.original?.code }, 'Offline operation failed');
        results.push({
          index, clientOfflineId: typeof raw?.clientOfflineId === 'string' ? raw.clientOfflineId.slice(0, 100) : null,
          status: 'failed', httpStatus: error.status || (expected ? 422 : 500),
          message: error instanceof ApiError ? error.message : expected ? 'Payload operasi offline tidak valid.' : 'Operasi tidak dapat disimpan.',
        });
      }
    }
    return send(res, results, { toastType: results.some(result => result.status === 'failed') ? 'warning' : 'success' });
  });
}
module.exports = { progressRoutes, syncRoutes, syncProgress, idempotent, offlineKey };
