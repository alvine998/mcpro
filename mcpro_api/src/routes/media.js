const { models: m } = require('../models');
const { z, Op, id, note, filters, coordinates, page, order, send, list, ensure } = require('../services/http');
const { allow, unitJoin, findUnit, audit, canInspect } = require('../services/access');
const { upload, picture, movie, stored, withFile } = require('../services/uploads');
const { digest } = require('../services/crypto');
const { idempotent, offlineKey } = require('./progress');
const storage = require('../config/storage');
const dto = require('../services/dto');

const fields = z.object({
  unitId: id, milestoneId: id, progressUpdateId: id.optional(),
  mediaType: z.enum(['photo', 'video']).default('photo'), caption: note.default(''),
  takenAt: z.iso.datetime({ offset: true }).transform(value => new Date(value)),
  latitude: coordinates.shape.latitude, longitude: coordinates.shape.longitude,
  addressLabel: coordinates.shape.addressLabel, clientOfflineId: offlineKey.optional(),
});
const mediaIncludes = req => [
  unitJoin(req, {
    ...(req.queryInput?.unitId && { id: req.queryInput.unitId }),
    ...(req.queryInput?.projectId && { project_id: req.queryInput.projectId }),
  }, ['project']), 'milestone', { association: 'uploader', attributes: ['name'] },
];
function visible(req) {
  if (!canInspect(req)) return { approval_status: 'approved' };
  if (req.actor.role.code === 'field_supervisor') return {
    [Op.or]: [{ approval_status: 'approved' }, { uploaded_by: req.actor.id }],
  };
  return {};
}
async function mediaById(req, id) {
  const row = await m.media_files.findOne({ where: { id, ...visible(req) }, include: mediaIncludes(req) });
  ensure(row, 404, 'Media tidak ditemukan.');
  return row;
}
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
  const input = z.object({ mediaId: id, progressUpdateId: id.optional() }).parse(payload);
  return idempotent(req, key, 'geotag_photo', input,
    transaction => attachMedia(req, input.mediaId, input.progressUpdateId, transaction));
}
function mediaRoutes(route) {
  const querySchema = filters.extend({ milestoneId: id.optional(), progressUpdateId: id.optional(), approvalStatus: z.enum(['approved', 'pending_pm', 'revision']).optional() });
  route('get', '/media', { summary: 'Galeri media dengan cakupan unit dan status publikasi', query: querySchema }, async (req, res) => {
    const query = req.queryInput;
    const result = await m.media_files.findAndCountAll({
      where: { [Op.and]: [visible(req), {
        ...(query.milestoneId && { milestone_id: query.milestoneId }),
        ...(query.progressUpdateId && { progress_update_id: query.progressUpdateId }),
        ...(query.approvalStatus && { approval_status: query.approvalStatus }),
      }] }, include: mediaIncludes(req),
      ...page(query), order: order(query, { takenAt: 'taken_at' }, [['taken_at', 'DESC'], ['id', 'DESC']]),
    });
    return list(res, result.rows, result.count, query, dto.media);
  });
  route('get', '/media/:id/download', { summary: 'Unduh atau putar media yang dapat diakses', binary: true }, async (req, res) => {
    const row = await mediaById(req, req.params.id);
    return storage.download(req, res, row.storage_key, row.content_type);
  });
  route('post', '/media/geotag', {
    summary: 'Unggah dan beri watermark media bergeotag', input: fields,
    middleware: [allow('field_supervisor'), upload(30)], multipart: true, file: 'file',
  }, async (req, res) => {
    ensure(req.file, 422, 'Unggah berkas foto atau video.');
    const input = req.input;
    const unit = await findUnit(req, input.unitId, { include: ['project'] });
    ensure(!unit.bast_signed_at && input.takenAt.getTime() <= Date.now() + 300000, 422, 'Waktu pengambilan atau status unit tidak valid.');
    ensure(await m.milestones.findOne({ where: { id: input.milestoneId, unit_id: unit.id } }), 404, 'Milestone tidak ditemukan.');
    const local = new Intl.DateTimeFormat('sv-SE', {
      timeZone: unit.project.timezone, dateStyle: 'short', timeStyle: 'long',
    }).format(input.takenAt);
    const stamp = local + ' | ' + input.latitude.toFixed(5) + ', ' + input.longitude.toFixed(5);
    const photo = input.mediaType === 'photo';
    const stampBuffer = photo ? await picture(req.file.buffer, stamp) : await movie(req.file.buffer, stamp);
    const file = await stored('progress', stampBuffer, [photo ? 'image/jpeg' : 'video/mp4']);
    const request = { ...input, takenAt: input.takenAt.toISOString(), contentHash: digest(req.file.buffer) };
    const result = await withFile(file, () => idempotent(req, input.clientOfflineId, 'media_upload', request, async transaction => {
      const current = await findUnit(req, unit.id, { lock: true, transaction });
      ensure(!current.bast_signed_at, 409, 'Unit sudah diserahterimakan.');
      if (input.progressUpdateId) {
        const progress = await m.progress_updates.findOne({ where: {
          id: input.progressUpdateId, unit_id: unit.id, milestone_id: input.milestoneId, submitted_by: req.actor.id,
        }, transaction });
        ensure(progress, 404, 'Usulan progres tidak ditemukan.');
        ensure(progress.approval_status === 'pending_pm', 409, 'Usulan progres sudah diputuskan.');
      }
      const media = await m.media_files.create({
        unit_id: unit.id, milestone_id: input.milestoneId, progress_update_id: input.progressUpdateId,
        media_type: input.mediaType, caption: input.caption, taken_at: input.takenAt, latitude: input.latitude,
        longitude: input.longitude, address_label: input.addressLabel, uploaded_by: req.actor.id,
        storage_key: file.key, content_type: file.type,
      }, { transaction });
      await audit(req, 'upload_media', 'unit', current, transaction, null, { mediaId: media.id, updateId: media.progress_update_id });
      return { entityId: media.id, unitId: unit.id };
    }));
    if (result.replayed) await storage.remove(file.key).catch(() => {});
    return send(res, dto.media(await mediaById(req, result.entityId)), { status: result.replayed ? 200 : 201 });
  });
}
module.exports = { mediaRoutes, syncMedia };
