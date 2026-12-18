const { db, models: m } = require('../models');
const { ensure, id, today } = require('./http');
const { audit, findUnit, unitJoin } = require('./access');
const { notify, unitBuyers } = require('./delivery');
const { round, scheduleFor } = require('./schedule');
const { idempotent } = require('./idempotency');
const { digest } = require('./crypto');
const { progressBody } = require('../validators/field');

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

function syncProgress(req, payload, key) {
  const data = { ...progressBody.parse(payload), clientOfflineId: key };
  const unitId = id.parse(payload.unitId);
  const milestoneId = id.parse(payload.milestoneId);
  return idempotent(req.actor.id, key, 'progress_update', { unitId, milestoneId, ...data },
    transaction => submitProgress(req, unitId, milestoneId, data, transaction));
}

async function syncBlockUnitProgress(req, unitId, input) {
  const { clientOfflineId, stageOrder, updateDate, progressPercent, notes } = input;
  const key = clientOfflineId ? 'bulk:' + digest(clientOfflineId + ':' + unitId) : undefined;
  const actorId = req.actor.id;
  if (key) {
    // Earlier versions recorded accepted units as ordinary progress operations.
    const previous = await m.offline_operations.findOne({ where: {
      actor_id: actorId, client_offline_id: key, operation_type: 'progress_update',
    } });
    if (previous) {
      const proposal = await m.progress_updates.findByPk(previous.entity_id, { include: ['milestone'] });
      ensure(proposal?.unit_id === unitId && proposal.milestone?.order_no === stageOrder &&
        proposal.progress_percent === progressPercent && proposal.notes === notes &&
        proposal.update_date === updateDate, 409, 'clientOfflineId sudah dipakai untuk operasi lain.');
      return { ...previous.result_json, replayed: true };
    }
  }

  return idempotent(actorId, key, 'bulk_progress', { ...input, unitId }, async transaction => {
    const stage = await m.milestones.findOne({ where: { unit_id: unitId, order_no: stageOrder }, transaction });
    ensure(stage, 422, 'Milestone tidak tersedia.');
    const ids = (stage.sub_items_json ?? [])
      .filter(item => progressPercent === 100 || item.completed)
      .map(item => item.id);
    const data = progressBody.parse({
      progressPercent, notes, updateDate, subItemIdsCompleted: ids, clientOfflineId: key,
    });
    return submitProgress(req, unitId, stage.id, data, transaction);
  });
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

module.exports = { syncBlockUnitProgress, syncProgress, review };
