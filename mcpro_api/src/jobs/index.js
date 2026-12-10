const cron = require('node-cron');
const { db, models: m } = require('../models');
const { env } = require('../config/env');
const { Op, today, dayAdd, dayDiff } = require('../services/http');
const { scheduleFor, plannedAt } = require('../services/schedule');
const { projectStaff, notify, drain } = require('../services/delivery');
const { audit } = require('../services/access');

async function delays(now = new Date()) {
  const units = await m.units.findAll({ where: { schedule_status: { [Op.ne]: 'completed' } }, attributes: ['id', 'project_id'] });
  const grouped = Map.groupBy(units, unit => unit.project_id);
  for (const [projectId, rows] of grouped) {
    const project = await m.projects.findByPk(projectId);
    if (!project) continue;
    const recipients = await projectStaff(projectId, ['pm', 'owner']);
    const day = today(project.timezone, now);
    const week = dayAdd(day, -((new Date(day).getUTCDay() + 6) % 7));
    for (const row of rows) {
      await db.transaction(async transaction => {
        const unit = await m.units.findByPk(row.id, { lock: true, transaction });
        if (!unit || unit.schedule_status === 'completed') return;
        const stages = await m.milestones.findAll({ where: { unit_id: row.id }, transaction });
        const before = { schedule_status: unit.schedule_status, delay_days: unit.delay_days, planned_progress: unit.planned_progress };
        const { current, early } = scheduleFor(unit, stages, project.timezone, now);
        await unit.update(current, { transaction });
        if (before.schedule_status !== current.schedule_status || before.delay_days !== current.delay_days) {
          await audit({}, 'evaluate_schedule', 'unit', unit, transaction, before, current);
        }
        const riskStages = stages.filter(stage => stage.planned_end && stage.planned_start && stage.progress_percent < 100 &&
          dayDiff(day, stage.planned_end) >= 0 && dayDiff(day, stage.planned_end) <= env.EARLY_WARNING_DAYS &&
          plannedAt(stage, day) > stage.weight_percent * stage.progress_percent / 100);
        const delayed = current.schedule_status === 'delayed';
        if (early || delayed) await notify(recipients, {
          key: delayed ? 'delay:' + unit.id + ':' + week : 'risk:' + unit.id + ':' + riskStages[0].id + ':' + riskStages[0].planned_end,
          title: delayed ? 'Unit terlambat ' + unit.code : 'Peringatan jadwal ' + unit.code,
          body: delayed ? 'Aktual ' + unit.overall_progress + '% dan rencana ' + current.planned_progress + '%.' : 'Target ' + riskStages[0].name + ' mendekat.',
          category: 'approval', severity: delayed ? 'critical' : 'warning', unitId: unit.id, projectId,
        }, transaction);
      });
    }
  }
  const tickets = await m.tickets.findAll({
    where: { type: 'complaint', status: ['open', 'in_progress'], target_date: { [Op.lt]: dayAdd(today('Asia/Jayapura', now), 1) } },
    include: [{ association: 'unit', required: true, include: ['project'] }],
  });
  for (const ticket of tickets) {
    if (ticket.target_date >= today(ticket.unit.project.timezone, now)) continue;
    await db.transaction(async transaction => {
      const current = await m.tickets.findByPk(ticket.id, { lock: true, transaction });
      if (current.status === 'resolved' || current.target_date >= today(ticket.unit.project.timezone, now)) return;
      await notify(await projectStaff(ticket.unit.project_id, ['pm', 'owner'], transaction), {
        key: 'sla:' + ticket.id + ':' + current.target_date, title: 'SLA komplain terlewati',
        body: 'Tiket ' + ticket.ticket_code + ' melampaui target penanganan.',
        category: 'ticket', severity: 'critical', unitId: ticket.unit_id, projectId: ticket.unit.project_id,
      }, transaction);
    });
  }
}
async function weekly(now = new Date()) {
  const schedules = await m.weekly_schedules.findAll({ where: { enabled: true } });
  for (const setting of schedules) {
    const date = today(setting.timezone, now);
    const time = new Intl.DateTimeFormat('sv-SE', { timeZone: setting.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
    if (new Date(date).getUTCDay() !== setting.day_of_week || time < setting.report_time) continue;
    const user = await m.users.findByPk(setting.user_id, { include: ['role'] });
    if (!user?.is_active || user.role.code !== 'owner') continue;
    await db.transaction(transaction => notify([user.id], {
      key: 'weekly:' + date, category: 'announcement', title: 'Laporan mingguan Midland',
      body: 'Laporan progres konstruksi tersedia dalam lampiran.', channels: setting.channels, report: true,
    }, transaction));
  }
}
function startJobs(logger) {
  if (!env.JOBS_ENABLED) return [];
  const guard = (name, task) => async () => {
    try { await task(); } catch (error) { logger.error({ job: name, code: error.original?.code || error.code, errorName: error.name }, 'Job failed'); }
  };
  return [
    cron.schedule('*/5 * * * * *', guard('deliveries', drain), { noOverlap: true }),
    cron.schedule('* * * * *', guard('weekly', weekly), { noOverlap: true }),
    cron.schedule('0 1 * * *', guard('delay', delays), { timezone: 'Asia/Jakarta', noOverlap: true }),
    cron.schedule('0 4 * * *', guard('sessions', () => m.sessions.destroy({ where: { expires_at: { [Op.lt]: new Date() } } })), { timezone: 'Asia/Jakarta', noOverlap: true }),
  ];
}
module.exports = { startJobs, delays, weekly };
