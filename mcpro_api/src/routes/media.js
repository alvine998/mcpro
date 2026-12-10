const { z, id, note, filters, coordinates } = require('../services/http');
const { allow } = require('../services/access');
const { upload } = require('../services/uploads');
const { offlineKey } = require('../services/idempotency');
const media = require('../controllers/media');

const fields = z.object({
  unitId: id, milestoneId: id, progressUpdateId: id.optional(),
  mediaType: z.enum(['photo', 'video']).default('photo'), caption: note.default(''),
  takenAt: z.iso.datetime({ offset: true }).transform(value => new Date(value)),
  latitude: coordinates.shape.latitude, longitude: coordinates.shape.longitude,
  addressLabel: coordinates.shape.addressLabel, clientOfflineId: offlineKey.optional(),
});

function mediaRoutes(route) {
  const querySchema = filters.extend({ milestoneId: id.optional(), progressUpdateId: id.optional(), approvalStatus: z.enum(['approved', 'pending_pm', 'revision']).optional() });
  route('get', '/media', { summary: 'Galeri media dengan cakupan unit dan status publikasi', query: querySchema }, media.listMedia);
  route('get', '/media/:id/download', { summary: 'Unduh atau putar media yang dapat diakses', binary: true }, media.downloadMedia);
  route('post', '/media/geotag', {
    summary: 'Unggah dan beri watermark media bergeotag', input: fields,
    middleware: [allow('field_supervisor'), upload(30)], multipart: true, file: 'file',
  }, media.uploadMedia);
}

module.exports = { mediaRoutes };
