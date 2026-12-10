const { models: m } = require('../models');
const { z, id, ensure } = require('./http');
const { audit, findUnit } = require('./access');
const { idempotent } = require('./idempotency');

const mediaAttachmentInput = z.object({ mediaId: id, progressUpdateId: id.optional() });

async function attachMedia(req, mediaId, progressUpdateId, transaction) {
  const file = await m.media_files.findOne({ where: { id: mediaId, uploaded_by: req.actor.id }, transaction });
  ensure(file, 404, 'Lampiran tidak ditemukan.');
  const unit = await findUnit(req, file.unit_id, { lock: true, transaction });
  const current = await m.media_files.findByPk(file.id, { lock: true, transaction });
  ensure(current && !unit.bast_signed_at, 409, 'Unit tidak menerima lampiran baru.');
  if (progressUpdateId) {
    const update = await m.progress_updates.findOne({
      where: { id: progressUpdateId, unit_id: unit.id, milestone_id: file.milestone_id, submitted_by: req.actor.id }, transaction,
    });
    ensure(update, 404, 'Usulan progres tidak ditemukan.');
    if (current.progress_update_id !== update.id) {
      ensure(!current.progress_update_id && update.approval_status === 'pending_pm', 409, 'Usulan tertutup atau lampiran sudah terhubung.');
      await current.update({ progress_update_id: update.id }, { transaction });
      await audit(req, 'attach_media', 'unit', unit, transaction, null, { mediaId: file.id, updateId: update.id });
    }
  }
  return { entityId: current.id, unitId: unit.id, progressUpdateId: current.progress_update_id };
}

function syncMedia(req, payload, key) {
  const input = mediaAttachmentInput.parse(payload);
  return idempotent(req.actor.id, key, 'geotag_photo', input,
    transaction => attachMedia(req, input.mediaId, input.progressUpdateId, transaction));
}

module.exports = { syncMedia };
