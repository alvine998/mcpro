const { env } = require('../config/env');
const { today, dayDiff } = require('./http');

const round = value => Math.round(value * 100) / 100;
function plannedAt(stage, day) {
  if (!stage.planned_start || !stage.planned_end || day < stage.planned_start) return 0;
  if (day >= stage.planned_end) return stage.weight_percent;
  return stage.weight_percent * dayDiff(stage.planned_start, day) / dayDiff(stage.planned_start, stage.planned_end);
}
function scheduleFor(unit, milestones, zone, now = new Date()) {
  const day = today(zone, now);
  const planned = round(milestones.reduce((sum, stage) => sum + plannedAt(stage, day), 0));
  const overdue = milestones.filter(stage => stage.progress_percent < 100 && stage.planned_end && stage.planned_end < day);
  const days = Math.max(0, ...overdue.map(stage => dayDiff(stage.planned_end, day)));
  const delay = days > 0 || planned - unit.overall_progress > env.DELAY_THRESHOLD;
  const completed = milestones.length > 0 && milestones.every(stage => stage.progress_percent >= 100);
  const early = milestones.some(stage => stage.progress_percent < 100 && stage.planned_start && stage.planned_end &&
    stage.planned_start <= day && dayDiff(day, stage.planned_end) >= 0 && dayDiff(day, stage.planned_end) <= env.EARLY_WARNING_DAYS &&
    plannedAt(stage, day) - stage.weight_percent * stage.progress_percent / 100 > 0);
  return {
    current: {
      planned_progress: planned, schedule_status: completed ? 'completed' : delay ? 'delayed' : 'on_track',
      delay_days: completed ? 0 : days,
    },
    early,
  };
}
module.exports = { round, plannedAt, scheduleFor };
