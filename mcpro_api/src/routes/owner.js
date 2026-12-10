const { z, id, timezone, filters } = require('../services/http');
const { allow } = require('../services/access');
const owner = require('../controllers/owner');

const ownerOnly = [allow('owner')];
const managers = [allow('admin', 'pm', 'owner')];
const scheduled = z.object({
  enabled: z.boolean(), dayOfWeek: z.number().int().min(0).max(6), time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  timezone, channels: z.array(z.enum(['email', 'whatsapp'])).max(2),
});
const reportQuery = filters.extend({
  format: z.enum(['pdf', 'excel']).default('pdf'), scheduleStatus: z.enum(['on_track', 'delayed', 'completed', 'not_started']).optional(),
  contractorName: z.string().max(160).optional(), supervisorId: id.optional(), supervisorName: z.string().max(160).optional(),
});

function ownerRoutes(route) {
  route('get', '/owner/portfolio-summary', { summary: 'KPI portofolio Owner', middleware: ownerOnly, query: filters }, owner.getPortfolioSummary);
  route('get', '/owner/delayed-units', { summary: 'Peringkat unit dan kontraktor terlambat', middleware: managers,
    query: reportQuery.extend({ limit: filters.shape.limit.default(10), blockName: z.string().max(100).optional() }),
  }, owner.getDelayedUnits);
  route('get', '/owner/s-curve/:projectId', { summary: 'S-curve mingguan rencana dan aktual tervalidasi', middleware: ownerOnly, query: filters }, owner.getSCurve);
  route('get', '/owner/heatmap', { summary: 'Koordinat dan status proyek/unit untuk site plan', middleware: ownerOnly, query: filters }, owner.getHeatmap);
  route('get', '/owner/sales-progress', { summary: 'Agregat penjualan dan progres', middleware: ownerOnly, query: filters }, owner.getSalesProgress);
  route('get', '/owner/weekly-report', { summary: 'Unduh laporan mingguan Owner', middleware: ownerOnly, query: filters, binary: true, contentTypes: ['application/pdf'] }, owner.downloadWeeklyReport);
  route('get', '/owner/weekly-report/schedule', { summary: 'Baca jadwal pengiriman laporan Owner', middleware: ownerOnly }, owner.getWeeklySchedule);
  route('put', '/owner/weekly-report/schedule', { summary: 'Atur pengiriman laporan Owner', middleware: ownerOnly, input: scheduled }, owner.updateWeeklySchedule);
  route('get', '/reports/export', { summary: 'Ekspor progres PDF atau Excel sesuai cakupan', middleware: [allow('admin', 'pm', 'owner', 'finance')], query: reportQuery, binary: true,
    contentTypes: ['application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  }, owner.exportProgressReport);
  const auditQuery = filters.extend({ actorId: id.optional(), entityName: z.string().max(60).optional() });
  route('get', '/audit-logs', { summary: 'Daftar audit log Admin', middleware: [allow('admin')], query: auditQuery }, owner.listAuditLogs);
}

module.exports = { ownerRoutes };
