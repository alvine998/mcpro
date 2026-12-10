const { models: m } = require('../models');
const { dayAdd, dayDiff, ensure, like, today } = require('./http');
const { projectWhere, unitWhere } = require('./access');
const { plannedAt, round } = require('./schedule');
const { unitFilterWhere } = require('./units');

async function getPortfolioData(req) {
  const query = req.queryInput || {};
  const include = ['project', 'cluster'];
  if (query.supervisorName) {
    include.push({ association: 'supervisor', attributes: [], required: true, where: { name: like(query.supervisorName) } });
  }
  const [projects, units] = await Promise.all([
    m.projects.findAll({ where: projectWhere(req, query.projectId ? { id: query.projectId } : {}), order: [['name', 'ASC']] }),
    m.units.findAll({ where: unitWhere(req, unitFilterWhere(query)), include, order: [['code', 'ASC']] }),
  ]);
  ensure(!query.projectId || projects.length, 404, 'Proyek tidak ditemukan.');
  return { projects, units };
}

function rankDelayedUnits(units, limit) {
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

async function buildProgressCurve(project, query) {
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

module.exports = { getPortfolioData, rankDelayedUnits, buildProgressCurve };
