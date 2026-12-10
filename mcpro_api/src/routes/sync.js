const { z } = require('../services/http');
const { allow } = require('../services/access');
const { syncBatch } = require('../controllers/sync');

const progressRoles = [allow('field_supervisor')];

function syncRoutes(route) {
  route('post', '/sync/batch', {
    summary: 'Proses operasi offline secara idempoten', input: z.object({ items: z.array(z.unknown()).min(1).max(100) }), middleware: progressRoles,
    example: [{ clientOfflineId: 'queue-10', status: 'synced', entityId: 'ba277347-9912-40d0-8182-970143c0b299', replayed: false }],
  }, syncBatch);
}

module.exports = { syncRoutes };
