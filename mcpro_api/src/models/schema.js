const { DataTypes: D } = require('sequelize');

const field = (type, allowNull = false) => ({ type, allowNull });
const str = (length = 255, nullable = false) => field(D.STRING(length), nullable);
const text = (nullable = true) => field(D.TEXT, nullable);
const id = () => ({ ...str(36), primaryKey: true });
const ref = (model, nullable = false, onDelete = 'RESTRICT') => ({
  ...str(36, nullable), references: { model, key: 'id' }, onDelete, onUpdate: 'CASCADE',
});
const key = () => str(36);
const int = (defaultValue = 0) => ({ ...field(D.INTEGER.UNSIGNED), defaultValue });
const dec = (defaultValue = 0) => ({ ...field(D.DOUBLE), defaultValue });
const date = (nullable = true) => field(D.DATEONLY, nullable);
const time = (nullable = true) => field(D.DATE(3), nullable);
const bool = (defaultValue = false) => ({ ...field(D.BOOLEAN), defaultValue });
const json = () => field(D.JSON, true);
const state = (values, defaultValue) => ({ ...field(D.ENUM(...values)), ...(defaultValue && { defaultValue }) });
const latitude = () => field(D.DOUBLE, true);
const longitude = latitude;
const approval = (value = 'approved') => state(['approved', 'pending_pm', 'revision'], value);
const table = (attributes, unique = [], indexes = []) => ({ attributes: { id: id(), ...attributes }, unique, indexes });

const schema = {
  roles: table({ code: str(32), name: str(100) }, [['code']]),
  users: table({
    role_id: ref('roles'), name: str(160), email: str(254), phone: text(), password_hash: str(100, true),
    otp_code_hash: str(64, true), otp_expires_at: time(), otp_sent_at: time(), otp_attempts: int(),
    biometric_enabled: bool(), wa_notif: bool(), push_notif: bool(true), is_active: bool(true),
    consent_at: time(), consent_version: str(40, true),
  }, [['email']]),
  sessions: table({ user_id: ref('users', false, 'CASCADE'), expires_at: time(false) }, [], [['user_id'], ['expires_at']]),
  devices: table({ user_id: ref('users', false, 'CASCADE'), token_digest: str(64), fcm_token: text(false) }, [['token_digest']], [['user_id']]),
  projects: table({
    code: str(60), name: str(160), address: str(), latitude: latitude(), longitude: longitude(),
    total_units: int(), timezone: str(40),
  }, [['code']]),
  project_members: table({ project_id: ref('projects', false, 'CASCADE'), user_id: ref('users', false, 'CASCADE') }, [['user_id', 'project_id']], [['project_id', 'user_id']]),
  cluster_blocks: table({
    project_id: ref('projects'), cluster_name: str(100), block_name: str(100), siteplan_svg_ref: str(500, true),
  }, [['project_id', 'cluster_name', 'block_name']]),
  unit_types: table({
    project_id: ref('projects'), name: str(100), land_area_m2: dec(), building_area_m2: dec(), specs_json: json(),
  }, [['project_id', 'name']]),
  milestone_templates: table({
    project_id: ref('projects', true), unit_type_id: ref('unit_types', true), name: str(160), is_default: bool(),
  }, [], [['project_id', 'unit_type_id']]),
  milestone_template_items: table({
    template_id: ref('milestone_templates', false, 'CASCADE'), order_no: int(), name: str(160),
    weight_percent: dec(), sub_items_json: json(),
  }, [['template_id', 'order_no']]),
  units: table({
    project_id: ref('projects'), cluster_block_id: ref('cluster_blocks'), unit_type_id: ref('unit_types'),
    code: str(60), supervisor_id: ref('users', true), marketing_id: ref('users', true),
    contractor_name: str(160, true), overall_progress: dec(), planned_progress: dec(), estimated_handover: date(),
    schedule_status: state(['on_track', 'delayed', 'completed'], 'on_track'), delay_days: int(),
    latitude: latitude(), longitude: longitude(), sale_type: state(['cash', 'kpr', 'inhouse', 'available'], 'available'),
    bast_signed_at: time(), bast_number: str(100, true), bast_signer_name: str(160, true),
    bast_signed_date: date(), bast_notes: text(), bast_signer_id: ref('users', true), last_progress_at: time(),
  }, [['project_id', 'code'], ['bast_number']], [['project_id', 'schedule_status', 'delay_days'], ['cluster_block_id', 'code'], ['supervisor_id', 'code']]),
  buyers: table({ user_id: ref('users') }, [['user_id']]),
  unit_buyers: table({
    unit_id: ref('units', false, 'CASCADE'), buyer_id: ref('buyers'),
  }, [['buyer_id', 'unit_id']], [['unit_id', 'buyer_id']]),
  milestones: table({
    unit_id: ref('units', false, 'CASCADE'), order_no: int(), name: str(160), weight_percent: dec(),
    progress_percent: dec(), status: state(['pending', 'in_progress', 'completed'], 'pending'),
    approval_status: approval(), planned_start: date(), planned_end: date(), actual_end: date(), sub_items_json: json(),
    notes: text(), approved_version: int(),
  }, [['unit_id', 'order_no']]),
  baselines: table({
    milestone_id: ref('milestones', false, 'CASCADE'), changed_by: ref('users'), planned_start: date(false), planned_end: date(false),
  }, [], [['milestone_id', 'created_at']]),
  progress_updates: table({
    unit_id: ref('units'), milestone_id: ref('milestones'), submitted_by: ref('users'), progress_percent: dec(),
    sub_items_json: json(), notes: text(), update_date: date(false), client_offline_id: str(100, true),
    previous_progress: dec(), base_version: int(), approval_status: approval('pending_pm'),
  }, [['submitted_by', 'client_offline_id']], [['unit_id', 'approval_status', 'created_at'], ['milestone_id', 'approval_status']]),
  approvals: table({
    progress_update_id: ref('progress_updates'), reviewed_by_pm_id: ref('users'),
    decision: state(['approved', 'revision']), comment: text(), reviewed_at: time(false),
  }, [['progress_update_id']]),
  progress_history: table({
    unit_id: ref('units'), milestone_id: ref('milestones'), progress_update_id: ref('progress_updates'),
    progress_percent: dec(), overall_progress: dec(), effective_date: date(false), approved_at: time(false),
  }, [['progress_update_id']], [['unit_id', 'effective_date']]),
  media_files: table({
    unit_id: ref('units'), milestone_id: ref('milestones'), progress_update_id: ref('progress_updates', true),
    media_type: state(['photo', 'video']), storage_key: str(500), content_type: str(100), caption: text(),
    taken_at: time(false), latitude: latitude(), longitude: longitude(), address_label: str(255, true),
    uploaded_by: ref('users'), approval_status: approval('pending_pm'),
  }, [], [['unit_id', 'approval_status', 'taken_at'], ['progress_update_id']]),
  documents: table({
    unit_id: ref('units', true), project_id: ref('projects'), category: state(['SPR', 'PPJB', 'Denah', 'PBG', 'Sertifikat', 'BAST']),
    title: str(160), storage_key: str(500, true), content_type: str(100, true), file_size: int(),
    verified: bool(), archived: bool(), uploaded_by: ref('users'),
  }, [], [['project_id', 'archived'], ['unit_id', 'verified', 'archived']]),
  payment_termins: table({
    unit_id: ref('units'), termin_number: int(), label: str(160), due_date: date(false), amount: field(D.DECIMAL(18, 2)),
    status: state(['paid', 'upcoming', 'due_soon'], 'upcoming'), party: state(['buyer', 'contractor'], 'buyer'), linked_milestone: ref('milestones', true),
    invoice_key: str(500, true), receipt_key: str(500, true),
  }, [['unit_id', 'party', 'termin_number']]),
  tickets: table({
    ticket_code: str(60), unit_id: ref('units'), type: state(['complaint', 'defect']), category: str(100, true), area: str(160, true),
    title: str(160, true), description: text(false), severity: state(['minor', 'major', 'critical']),
    priority: state(['low', 'medium', 'high'], 'medium'),
    status: state(['open', 'in_progress', 'resolved', 'fixing', 'verified'], 'open'),
    target_date: date(false), reported_date: date(), assigned_to: str(160, true), photo_key: str(500, true), photo_type: str(100, true),
    latitude: latitude(), longitude: longitude(), address_label: str(255, true), last_reply: text(), submitted_by: ref('users'),
  }, [['ticket_code']], [['unit_id', 'type', 'status'], ['type', 'status', 'target_date']]),
  site_visits: table({
    unit_id: ref('units'), buyer_id: ref('buyers'), visit_date: date(false), time_slot: str(60),
    visitor_count: int(), notes: text(), status: state(['requested', 'confirmed', 'cancelled'], 'requested'),
  }, [], [['unit_id', 'visit_date']]),
  daily_field_reports: table({
    project_id: ref('projects'), cluster_id: ref('cluster_blocks'), report_date: date(false), weather: str(40),
    worker_count: int(), active_units_count: int(), obstacles: text(), notes: text(), submitted_by: ref('users'),
  }, [], [['project_id', 'report_date'], ['submitted_by', 'report_date']]),
  announcements: table({
    project_id: ref('projects', true), cluster_id: ref('cluster_blocks', true), unit_id: ref('units', true),
    title: str(160), body: text(false), sent_by: ref('users'), channels: json(), audience_count: int(),
  }),
  notifications: table({
    user_id: ref('users', false, 'CASCADE'), project_id: ref('projects', true, 'SET NULL'), unit_id: ref('units', true, 'SET NULL'),
    title: str(160), body: text(false), category: str(32), severity: str(12), read_at: time(), event_key: str(150),
  }, [['user_id', 'event_key']], [['user_id', 'created_at']]),
  notification_deliveries: table({
    user_id: ref('users', false, 'CASCADE'), event_key: str(150), channel: state(['email', 'push', 'whatsapp']),
    payload: json(), status: state(['queued', 'sending', 'sent', 'failed'], 'queued'), attempts: int(),
    next_attempt_at: time(false), sent_at: time(), last_error: str(500, true),
  }, [['user_id', 'event_key', 'channel']], [['status', 'next_attempt_at']]),
  offline_operations: table({
    actor_id: ref('users'), client_offline_id: str(100), operation_type: str(32), request_hash: str(64),
    entity_id: key(), result_json: json(),
  }, [['actor_id', 'client_offline_id']]),
  audit_logs: table({
    actor_id: ref('users', true), project_id: ref('projects', true, 'SET NULL'), action: str(100),
    entity_name: str(60), entity_id: key(), before_json: json(), after_json: json(), ip_address: str(60, true),
  }, [], [['project_id', 'created_at'], ['entity_name', 'entity_id', 'created_at']]),
  weekly_schedules: table({
    user_id: ref('users', false, 'CASCADE'), enabled: bool(), day_of_week: int(1),
    report_time: str(5), timezone: str(40), channels: json(),
  }, [['user_id']]),
};
const timestamps = { created_at: time(false), updated_at: time(false) };

function indexName(tableName, columns, unique) {
  const { createHash } = require('node:crypto');
  const suffix = createHash('sha256').update(columns.join(',')).digest('hex').slice(0, 10);
  return [tableName, unique ? 'uniq' : 'idx', suffix].join('_');
}

module.exports = { schema, timestamps, indexName };
