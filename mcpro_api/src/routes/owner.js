const { db, models: m } = require('../models');
const { z, Op, id, date, timezone, ensure, filters, page, list, send, dayAdd, dayDiff, today, match, order, range, like } = require('../services/http');
const { allow, audit, unitWhere, projectWhere } = require('../services/access');
const { metrics, portfolio, weeklyPdf, fileResponse, progressPdf, progressExcel } = require('../services/reports');
const { round, plannedAt } = require('../services/schedule');
const { channels } = require('../services/delivery');
const { unitFilterWhere } = require('./master');
const dto = require('../services/dto');

const owner = [allow('owner')];
const managers = [allow('admin', 'pm', 'owner')];
const scheduled = z.object({
  enabled: z.boolean(), dayOfWeek: z.number().int().min(0).max(6), time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  timezone, channels: z.array(z.enum(['email', 'whatsapp'])).max(2),
});
const defaultSchedule = { enabled: false, dayOfWeek: 1, time: '08:00', timezone: 'Asia/Jakarta', channels: ['email'] };
const scheduleDto = row => row ? {
  enabled: row.enabled, dayOfWeek: row.day_of_week, time: row.report_time, timezone: row.timezone, channels: row.channels,
} : defaultSchedule;
const reportQuery = filters.extend({
  format: z.enum(['pdf', 'excel']).default('pdf'), scheduleStatus: z.enum(['on_track', 'delayed', 'completed', 'not_started']).optional(),
  contractorName: z.string().max(160).optional(), supervisorId: id.optional(), supervisorName: z.string().max(160).optional(),
});
async function ownerData(req) {
  const query = req.queryInput || {};
  const [projects, units] = await Promise.all([
    m.projects.findAll({ where: projectWhere(req, query.projectId ? { id: query.projectId } : {}), order: [['name', 'ASC']] }),
    m.units.findAll({ where: unitWhere(req, unitFilterWhere(query)), include: ['project', 'cluster', ...(query.supervisorName ? [{ association: 'supervisor', attributes: [], required: true, where: { name: like(query.supervisorName) } }] : [])], order: [['code', 'ASC']] }),
  ]);
  ensure(!query.projectId || projects.length, 404, 'Proyek tidak ditemukan.');
  return { projects, units };
}
function ranking(units, limit) {
  const delayed = units.filter(unit => unit.schedule_status === 'delayed');
  delayed.sort((a, b) => b.delay_days - a.delay_days ||
    (b.planned_progress - b.overall_progress) - (a.planned_progress - a.overall_progress) || a.code.localeCompare(b.code));
  const byContractor = Map.groupBy(delayed.filter(unit => unit.contractor_name), unit => unit.contractor_name);
  const contractors = Array.from(byContractor, ([name, group]) => ({
    name, delayedUnits: group.length, maxDelayDays: Math.max(...group.map(unit => unit.delay_days)),
    averageDeviation: round(group.reduce((sum, unit) => sum + unit.planned_progress - unit.overall_progress, 0) / group.length),
  })).sort((a, b) => b.maxDelayDays - a.maxDelayDays || b.delayedUnits - a.delayedUnits || a.name.localeCompare(b.name));
  return {
    units: delayed.slice(0, limit).map(unit => ({
      id: unit.id, code: unit.code, projectId: unit.project_id, projectName: unit.project.name,
      clusterName: unit.cluster.cluster_name, blockName: unit.cluster.block_name, contractorName: unit.contractor_name,
      overallProgress: unit.overall_progress, plannedProgress: unit.planned_progress, delayDays: unit.delay_days,
    })), contractors: contractors.slice(0, limit), totalDelayedUnits: delayed.length,
  };
}
async function curve(project, query) {
  const units = await m.units.findAll({ where: { project_id: project.id }, attributes: ['id'], include: [
    { association: 'milestones', separate: true, attributes: ['id', 'unit_id', 'weight_percent', 'planned_start', 'planned_end'] },
  ] });
  if (!units.length) return [];
  const stages = units.flatMap(unit => unit.milestones);
  const ids = stages.map(stage => stage.id);
  const [baseline, actual] = await Promise.all([
    m.baselines.findAll({ where: { milestone_id: ids }, order: [['created_at', 'ASC'], ['id', 'ASC']] }),
    m.progress_history.findAll({ where: { milestone_id: ids }, order: [['approved_at', 'ASC'], ['id', 'ASC']] }),
  ]);
  const byBaseline = Map.groupBy(baseline.map(row => ({ ...row.get(), recordedDay: today(project.timezone, row.created_at) })), row => row.milestone_id);
  const byActual = Map.groupBy(actual.map(row => ({ ...row.get(), recordedDay: today(project.timezone, row.approved_at) })), row => row.milestone_id);
  const now = today(project.timezone);
  const earliest = [...baseline.map(row => row.planned_start), ...actual.map(row => row.effective_date)].sort().at(0);
  if (!earliest) return [];
  const latest = [...stages.map(row => row.planned_end).filter(Boolean), now].sort().at(-1);
  const from = query.dateFrom || earliest;
  const to = query.dateTo || latest;
  ensure(from <= to && dayDiff(from, to) <= 3660, 422, 'Gunakan rentang laporan maksimal 10 tahun.');
  const week = day => dayAdd(day, -((new Date(day).getUTCDay() + 6) % 7));
  const points = [];
  for (let start = week(from); start <= to; start = dayAdd(start, 7)) {
    const end = dayAdd(start, 6);
    const expectedDay = end > to ? to : end;
    const currentDay = expectedDay > now ? now : expectedDay;
    let planned = 0;
    let approved = 0;
    for (const stage of stages) {
      const versions = byBaseline.get(stage.id) || [];
      const selected = versions.findLast(row => row.recordedDay <= expectedDay) || versions[0];
      if (selected) planned += plannedAt({ ...selected, weight_percent: stage.weight_percent }, expectedDay);
      const entry = byActual.get(stage.id)?.findLast(row => row.effective_date <= currentDay && row.recordedDay <= currentDay);
      approved += (entry?.progress_percent || 0) * stage.weight_percent / 100;
    }
    const actualDay = start > now ? null : round(approved / units.length);
    points.push({ weekStart: start, plannedProgress: round(planned / units.length), actualProgress: actualDay });
  }
  return points;
}
function ownerRoutes(route) {
  route('get', '/owner/portfolio-summary', { summary: 'KPI portofolio Owner', middleware: owner, query: filters }, async (req, res) => {
    const { projects, units } = await ownerData(req);
    return send(res, portfolio(projects, units));
  });
  route('get', '/owner/delayed-units', { summary: 'Peringkat unit dan kontraktor terlambat', middleware: managers,
    query: reportQuery.extend({ limit: filters.shape.limit.default(10), blockName: z.string().max(100).optional() }),
  }, async (req, res) => {
    const { units } = await ownerData(req);
    const result = units.filter(row => !req.queryInput.blockName || row.cluster.block_name === req.queryInput.blockName);
    return send(res, ranking(result, req.queryInput.limit));
  });
  route('get', '/owner/s-curve/:projectId', { summary: 'S-curve mingguan rencana dan aktual tervalidasi', middleware: owner, query: filters }, async (req, res) => {
    const project = await m.projects.findByPk(req.params.projectId);
    ensure(project, 404, 'Proyek tidak ditemukan.');
    const values = await curve(project, req.queryInput);
    const { offset, limit } = page(req.queryInput);
    return list(res, values.slice(offset, offset + limit), values.length, req.queryInput);
  });
  route('get', '/owner/heatmap', { summary: 'Koordinat dan status proyek/unit untuk site plan', middleware: owner, query: filters }, async (req, res) => {
    const { projects, units } = await ownerData(req);
    const summary = portfolio(projects, units);
    return send(res, {
      projects: projects.filter(row => row.latitude !== null && row.longitude !== null).map(row => ({
        ...dto.project(row), ...summary.projects.find(project => project.projectId === row.id),
      })),
      units: units.filter(row => row.latitude !== null && row.longitude !== null).map(row => ({
        id: row.id, code: row.code, projectId: row.project_id, clusterId: row.cluster_block_id,
        latitude: row.latitude, longitude: row.longitude, overallProgress: row.overall_progress,
        scheduleStatus: row.schedule_status, siteplanSvgRef: row.cluster.siteplan_svg_ref,
      })),
    });
  });
  route('get', '/owner/sales-progress', { summary: 'Agregat penjualan dan progres', middleware: owner, query: filters }, async (req, res) => {
    const { units } = await ownerData(req);
    const groups = Map.groupBy(units.filter(unit => unit.sale_type !== 'available'), unit => unit.sale_type);
    const rows = Array.from(groups, ([paymentType, group]) => {
      const data = metrics(group);
      return { paymentType, soldUnits: data.totalUnits, averageProgress: data.averageProgress, completedUnits: data.completedUnits };
    });
    const { limit, offset } = page(req.queryInput);
    return list(res, rows.slice(offset, offset + limit), rows.length, req.queryInput);
  });
  route('get', '/owner/weekly-report', { summary: 'Unduh laporan mingguan Owner', middleware: owner, query: filters, binary: true, contentTypes: ['application/pdf'] }, async (req, res) => {
    const { projectId } = req.queryInput;
    const project = projectId ? await m.projects.findByPk(projectId) : null;
    ensure(!projectId || project, 404, 'Proyek tidak ditemukan.');
    const setting = await m.weekly_schedules.findOne({ where: { user_id: req.actor.id } });
    return fileResponse(res, await weeklyPdf(projectId, project?.timezone || setting?.timezone), 'application/pdf', 'midland-weekly.pdf');
  });
  route('get', '/owner/weekly-report/schedule', { summary: 'Baca jadwal pengiriman laporan Owner', middleware: owner }, async (req, res) => {
    return send(res, scheduleDto(await m.weekly_schedules.findOne({ where: { user_id: req.actor.id } })));
  });
  route('put', '/owner/weekly-report/schedule', { summary: 'Atur pengiriman laporan Owner', middleware: owner, input: scheduled }, async (req, res) => {
    const value = req.input;
    const active = [...new Set(value.channels)];
    if (value.enabled) {
      ensure(active.length && active.every(channel => channels().includes(channel)), 422, 'Pilih kanal laporan yang tersedia.');
      if (active.includes('whatsapp')) ensure(req.actor.phone && req.actor.wa_notif && req.actor.consent_at, 422, 'Aktifkan WhatsApp dan persetujuan pada profil.');
    }
    await db.transaction(async transaction => {
      await m.users.findByPk(req.actor.id, { lock: true, transaction });
      const previous = await m.weekly_schedules.findOne({ where: { user_id: req.actor.id }, transaction });
      const [row] = await m.weekly_schedules.upsert({ user_id: req.actor.id, enabled: value.enabled, day_of_week: value.dayOfWeek,
        report_time: value.time, timezone: value.timezone, channels: active }, { transaction });
      await audit(req, 'update', 'weekly_schedule', { id: previous?.id || row.id }, transaction, scheduleDto(previous), { ...value, channels: active });
    });
    return send(res, { ...value, channels: active });
  });
  route('get', '/reports/export', { summary: 'Ekspor progres PDF atau Excel sesuai cakupan', middleware: [allow('admin', 'pm', 'owner', 'finance')], query: reportQuery, binary: true,
    contentTypes: ['application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  }, async (req, res) => {
    const { units } = await ownerData(req);
    if (req.queryInput.format === 'excel') return fileResponse(res, await progressExcel(units),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'midland-progress.xlsx');
    return fileResponse(res, await progressPdf(units), 'application/pdf', 'midland-progress.pdf');
  });
  const auditQuery = filters.extend({ actorId: id.optional(), entityName: z.string().max(60).optional() });
  route('get', '/audit-logs', { summary: 'Daftar audit log Admin', middleware: [allow('admin')], query: auditQuery }, async (req, res) => {
    const query = req.queryInput;
    const from = query.from || query.dateFrom;
    const to = query.to || query.dateTo;
    if (from && to) range(from, to);
    const result = await m.audit_logs.findAndCountAll({
      where: {
        ...(query.actorId && { actor_id: query.actorId }), ...(query.projectId && { project_id: query.projectId }),
        ...(query.entityName && { entity_name: query.entityName }),
        ...((from || to) && { created_at: {
          ...(from && { [Op.gte]: new Date(from + 'T00:00:00+07:00') }),
          ...(to && { [Op.lt]: new Date(dayAdd(to, 1) + 'T00:00:00+07:00') }),
        } }),
        ...match(query, ['action', 'entity_name', 'entity_id']),
      }, include: [{ association: 'actor', attributes: ['id', 'name'] }], ...page(query),
      order: order(query, { createdAt: 'created_at', entityName: 'entity_name' }, [['created_at', 'DESC'], ['id', 'DESC']]),
    });
    return list(res, result.rows, result.count, query, dto.auditEntry);
  });
}
module.exports = { ownerRoutes, ranking, curve };
