const { z } = require('zod');

const exampleId = 'ba277347-9912-40d0-8182-970143c0b299';
const examples = {
  units: { id: exampleId, code: 'A-01', projectId: exampleId, overallProgress: 12, plannedProgress: 15,
    scheduleStatus: 'on_track', milestones: [{ id: exampleId, order: 1, name: 'Persiapan & Pondasi', weightPercent: 15, progressPercent: 80, status: 'in_progress', approvalStatus: 'approved', subItems: [] }] },
  projects: { id: exampleId, code: 'MPL', name: 'Midland Pilot', address: 'Jakarta', timezone: 'Asia/Jakarta', totalUnits: 2 },
  clusters: { id: exampleId, projectId: exampleId, clusterName: 'Akasia', blockName: 'A' },
  'unit-types': { id: exampleId, projectId: exampleId, name: 'Tipe 60', landAreaM2: 90, buildingAreaM2: 60 },
  'milestone-templates': { id: exampleId, projectId: null, unitTypeId: null, name: 'Standar Midland', isDefault: true, items: [] },
  users: { id: exampleId, name: 'Buyer Midland', email: 'buyer@example.com', role: 'buyer', projectIds: [exampleId], active: true },
  roles: [{ id: exampleId, code: 'buyer', name: 'Buyer' }],
  approvals: { id: exampleId, unitId: exampleId, milestoneId: exampleId, progressPercent: 40, approvalStatus: 'pending_pm', media: [] },
  media: { id: exampleId, unitId: exampleId, milestoneId: exampleId, imageUrl: '/api/v1/media/' + exampleId + '/download',
    mediaType: 'photo', takenAt: '2026-12-10T03:30:00.000Z', approvalStatus: 'approved' },
  documents: { id: exampleId, unitId: exampleId, title: 'Denah Unit A-01', category: 'Denah', verified: true, archived: false,
    fileUrl: '/api/v1/documents/' + exampleId + '/download' },
  payments: { id: exampleId, unitId: exampleId, terminNumber: 1, label: 'Termin 1', dueDate: '2026-12-15', amount: 50000000,
    status: 'upcoming', party: 'buyer', linkedMilestone: 'Struktur', validatedProgress: 40 },
  tickets: { id: exampleId, unitId: exampleId, ticketCode: 'TKT-' + exampleId, type: 'complaint', status: 'open', targetDate: '2026-12-15' },
  'site-visits': { id: exampleId, unitId: exampleId, visitDate: '2026-12-15', timeSlot: '09:00 - 11:00 WIB', visitorCount: 2, status: 'requested' },
  'daily-reports': { id: exampleId, projectId: exampleId, clusterId: exampleId, reportDate: '2026-12-10', workerCount: 10, synced: true },
  defects: { id: exampleId, unitId: exampleId, severity: 'minor', status: 'open', targetFixDate: '2026-12-15' },
  announcements: { id: exampleId, audienceCount: 12, channels: ['in_app'] },
  notifications: { id: exampleId, title: 'Progres unit A-01', category: 'progress', createdAt: '2026-12-10T03:30:00.000Z', read: false },
  'audit-logs': { id: exampleId, actorId: exampleId, entityName: 'unit', entityId: exampleId, action: 'approve_progress' },
  'baseline-schedules': { updated: 2 },
  'portfolio-summary': { projectCount: 1, totalUnits: 25, averageProgress: 32, completedUnits: 5, delayedUnits: 3, projects: [] },
  'delayed-units': { units: [], contractors: [], totalDelayedUnits: 0 },
  's-curve': { weekStart: '2026-12-07', plannedProgress: 26, actualProgress: 23 },
  heatmap: { projects: [], units: [] },
  'sales-progress': { paymentType: 'cash', soldUnits: 2, averageProgress: 20, completedUnits: 0 },
  schedule: { enabled: true, dayOfWeek: 1, time: '08:00', timezone: 'Asia/Jakarta', channels: ['email'] },
};
const stamp = '2026-12-10T03:30:00.000Z';
const errorMessages = {
  400: 'JSON tidak valid.', 401: 'Silakan masuk.', 403: 'Peran tidak diizinkan.', 404: 'Data tidak ditemukan.',
  409: 'Data duplikat atau masih digunakan.', 413: 'Unggahan tidak dapat diproses.',
  416: 'Rentang berkas tidak valid.', 422: 'Periksa kembali data yang dikirim.',
  429: 'Terlalu banyak percobaan. Coba lagi nanti.', 500: 'Terjadi kesalahan pada layanan.',
  503: 'Layanan sementara tidak tersedia.',
};
const data = { nullable: true, description: 'Data DTO sesuai operasi.' };
const envelope = {
  type: 'object', required: ['success', 'message', 'toastType', 'data', 'timestamp'],
  properties: {
    success: { type: 'boolean' }, message: { type: 'string' }, toastType: { type: 'string', enum: ['success', 'warning', 'error', 'info'] },
    data, timestamp: { type: 'string', format: 'date-time' },
    pagination: { type: 'object', required: ['page', 'limit', 'total', 'totalPages'],
      properties: Object.fromEntries(['page', 'limit', 'total', 'totalPages'].map(key => [key, { type: 'integer', minimum: 0 }])) },
  },
};
function jsonSchema(value) {
  const result = z.toJSONSchema(value, { io: 'input', target: 'openapi-3.0', unrepresentable: 'any' });
  delete result.$schema;
  return result;
}
function operationOf(method, path, config) {
  const params = [...path.matchAll(/:([A-Za-z]+)/g)].map(([, name]) =>
    ({ in: 'path', name, required: true, schema: { type: 'string', format: 'uuid' }, example: exampleId }));
  const operation = {
    summary: config.summary, tags: [path.split('/')[1]], ...(config.public && { security: [] }),
    parameters: [...params, ...Object.entries(config.query ? jsonSchema(config.query).properties : {}).map(([name, schema]) => ({
      in: 'query', name, required: false, schema,
    }))], responses: {},
  };
  let request = config.input ? jsonSchema(config.input) : null;
  if (config.multipart) {
    request ||= { type: 'object', properties: {} };
    request.properties ||= {};
    request.properties[config.file || 'file'] = { type: 'string', format: 'binary' };
    if (!config.jsonAlso) request.required = [...(request.required || []), config.file || 'file'];
  }
  if (request) operation.requestBody = {
    required: !config.input?.isOptional(),
    content: config.multipart ? {
      'multipart/form-data': { schema: request },
      ...(config.jsonAlso && config.input && { 'application/json': { schema: jsonSchema(config.input) } }),
    } : { 'application/json': { schema: request } },
  };
  if (config.binary) {
    const content = Object.fromEntries((config.contentTypes || ['application/octet-stream']).map(type => [type, { schema: { type: 'string', format: 'binary' } }]));
    operation.responses[200] = { description: 'Berkas', content };
    if (path.includes('/download') || path.includes('/photo')) operation.responses[206] = { description: 'Rentang byte berkas', content };
  } else {
    const parts = path.split('/').filter(segment => segment && !segment.startsWith(':'));
    const key = parts.slice().reverse().find(part => Object.hasOwn(examples, part));
    const paginate = config.query && method === 'get' && !['portfolio-summary', 'delayed-units', 'heatmap'].includes(parts.at(-1)) ||
      path === '/notifications/read-all';
    let sample = config.example ?? (method === 'delete' ? { id: exampleId, deleted: true } : examples[key] ?? { id: exampleId });
    if (paginate && !Array.isArray(sample)) sample = [sample];
    const response = { description: 'Sukses', content: { 'application/json': {
      schema: { $ref: '#/components/schemas/Envelope' },
      example: { success: true, message: 'Berhasil.', toastType: 'success', data: sample, timestamp: stamp,
        ...(paginate && { pagination: { page: 1, limit: 25, total: sample.length, totalPages: sample.length ? 1 : 0 } }) },
    } } };
    if (path === '/auth/request-otp') operation.responses[202] = response;
    else {
      operation.responses[200] = response;
      if (method === 'post' && !['auth', 'notifications', 'sync', 'approvals', 'baseline-schedules'].includes(parts[0])) operation.responses[201] = response;
    }
  }
  for (const [status, message] of Object.entries(errorMessages)) {
    if (status === '416' && !config.binary) continue;
    operation.responses[status] = {
      description: message, content: { 'application/json': { schema: { $ref: '#/components/schemas/Envelope' },
        example: { success: false, message, toastType: status === '429' ? 'warning' : 'error', data: null, timestamp: stamp },
      } },
    };
  }
  return operation;
}
function openapi() {
  return {
    openapi: '3.0.3', info: {
      title: 'Midland Build Tracker API', version: '1.0.0',
      description: 'ID berupa UUID string. Tanggal bisnis YYYY-MM-DD mengikuti proyek. Timestamp ISO 8601 dalam UTC. Zona proyek Asia/Jakarta, Asia/Makassar, atau Asia/Jayapura. Respons daftar memakai data array dan metadata pagination. Gunakan Bearer token pada unduhan pribadi.',
    }, servers: [{ url: '/api/v1' }], security: [{ bearerAuth: [] }],
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas: { Envelope: envelope },
    }, paths: {},
  };
}
module.exports = { openapi, operationOf };
