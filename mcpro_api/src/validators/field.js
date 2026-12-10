const { z, id, date, note, line, percent, coordinates } = require('../services/http');
const { offlineKey } = require('../services/idempotency');

const progressBody = z.object({
  progressPercent: percent, notes: note.default(''), updateDate: date,
  subItemIdsCompleted: z.array(id).max(100), attachmentIds: z.array(id).max(30).default([]),
  clientOfflineId: offlineKey.optional(),
});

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

module.exports = { progressBody, reportBody, defectBody };
