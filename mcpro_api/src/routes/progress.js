const { z, id, date, note, percent, filters } = require('../services/http');
const { allow } = require('../services/access');
const { progressBody } = require('../validators/field');
const { offlineKey } = require('../services/idempotency');
const progress = require('../controllers/progress');

const progressRoles = [allow('field_supervisor')];
const decisionBody = z.object({ decision: z.enum(['approved', 'revision']), comment: note.optional() })
  .refine(value => value.decision !== 'revision' || Boolean(value.comment), 'Komentar wajib untuk revisi.');

function progressRoutes(route) {
  route('post', '/units/:unitId/milestones/:milestoneId/progress', {
    summary: 'Kirim usulan progres untuk verifikasi PM', input: progressBody, middleware: progressRoles,
    example: { queuedOffline: false, approvalStatus: 'pending_pm' },
  }, progress.submitMilestoneProgress);
  const bulk = z.object({
    projectId: id, clusterId: id, stageOrder: z.number().int().min(1).max(50), progressPercent: percent, notes: note.default(''),
    updateDate: date.optional(), clientOfflineId: offlineKey.optional(),
  });
  route('post', '/units/bulk-progress', { summary: 'Kirim usulan progres per blok', input: bulk, middleware: progressRoles }, progress.submitBlockProgress);
  route('get', '/approvals/pending', { summary: 'Daftar usulan menunggu PM', query: filters, middleware: [allow('pm')] }, progress.listPendingApprovals);
  route('post', '/approvals/:updateId/decision', { summary: 'Setujui atau revisi usulan progres', input: decisionBody, middleware: [allow('pm')] }, progress.decideApproval);
  route('get', '/units/:id/history', { summary: 'Riwayat unit sesuai tingkat akses', query: filters }, progress.getUnitHistory);
}

module.exports = { progressRoutes };
