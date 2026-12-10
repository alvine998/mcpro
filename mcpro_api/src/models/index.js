const { randomUUID } = require('node:crypto');
const { db } = require('../config/database');
const { schema } = require('./schema');

const models = Object.fromEntries(Object.entries(schema).map(([table, definition]) => [
  table, db.define(table, { ...definition.attributes, id: { ...definition.attributes.id, defaultValue: randomUUID } }, {
    tableName: table, freezeTableName: true, createdAt: 'created_at', updatedAt: 'updated_at',
  }),
]));

function belongs(table, name, target, foreignKey) {
  models[table].belongsTo(models[target], { as: name, foreignKey });
}
function many(table, name, target, foreignKey) {
  models[table].hasMany(models[target], { as: name, foreignKey });
}
belongs('users', 'role', 'roles', 'role_id');
belongs('buyers', 'user', 'users', 'user_id');
models.users.belongsToMany(models.projects, { as: 'projects', through: models.project_members, foreignKey: 'user_id', otherKey: 'project_id' });
models.projects.belongsToMany(models.users, { as: 'members', through: models.project_members, foreignKey: 'project_id', otherKey: 'user_id' });
models.units.belongsToMany(models.buyers, { as: 'buyers', through: models.unit_buyers, foreignKey: 'unit_id', otherKey: 'buyer_id' });
models.buyers.belongsToMany(models.units, { as: 'units', through: models.unit_buyers, foreignKey: 'buyer_id', otherKey: 'unit_id' });
belongs('units', 'project', 'projects', 'project_id');
belongs('units', 'cluster', 'cluster_blocks', 'cluster_block_id');
belongs('units', 'unitType', 'unit_types', 'unit_type_id');
belongs('units', 'supervisor', 'users', 'supervisor_id');
belongs('units', 'marketing', 'users', 'marketing_id');
many('projects', 'units', 'units', 'project_id');
many('units', 'milestones', 'milestones', 'unit_id');
many('milestone_templates', 'items', 'milestone_template_items', 'template_id');
many('progress_updates', 'media', 'media_files', 'progress_update_id');
for (const table of ['documents', 'payment_termins', 'media_files', 'tickets', 'site_visits', 'progress_updates']) {
  belongs(table, 'unit', 'units', 'unit_id');
}
belongs('media_files', 'milestone', 'milestones', 'milestone_id');
belongs('media_files', 'uploader', 'users', 'uploaded_by');
belongs('progress_updates', 'milestone', 'milestones', 'milestone_id');
belongs('progress_updates', 'submitter', 'users', 'submitted_by');
belongs('payment_termins', 'milestone', 'milestones', 'linked_milestone');
belongs('site_visits', 'buyer', 'buyers', 'buyer_id');
belongs('daily_field_reports', 'project', 'projects', 'project_id');
belongs('daily_field_reports', 'cluster', 'cluster_blocks', 'cluster_id');
belongs('daily_field_reports', 'submitter', 'users', 'submitted_by');
belongs('audit_logs', 'actor', 'users', 'actor_id');
many('progress_updates', 'approvals', 'approvals', 'progress_update_id');
belongs('documents', 'project', 'projects', 'project_id');
module.exports = { db, models };
