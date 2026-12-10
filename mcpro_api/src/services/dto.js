const { decrypt } = require('./crypto');
const { canInspect } = require('./access');

const url = path => '/api/v1' + path;
const coord = (row, fallback) => ({
  latitude: row.latitude ?? fallback?.latitude ?? null,
  longitude: row.longitude ?? fallback?.longitude ?? null,
  addressLabel: row.address_label || fallback?.address || '',
});
function profile(user, projects = []) {
  return {
    id: user.id, name: user.name, email: user.email, phone: decrypt(user.phone),
    role: user.role.code, roleLabel: user.role.name, projectIds: projects ?? ['*'],
    projectScope: projects === null ? 'Semua proyek' : projects.length + ' proyek',
    avatarInitials: user.name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase(),
    biometricEnabled: user.biometric_enabled, whatsappNotifEnabled: user.wa_notif,
    pushNotifEnabled: user.push_notif, active: user.is_active,
    consentAt: user.consent_at, consentVersion: user.consent_version,
  };
}
function project(row) {
  return {
    id: row.id, code: row.code, name: row.name, address: row.address,
    latitude: row.latitude, longitude: row.longitude, timezone: row.timezone, totalUnits: Number(row.total_units),
  };
}
function cluster(row) {
  return { id: row.id, projectId: row.project_id, clusterName: row.cluster_name, blockName: row.block_name, siteplanSvgRef: row.siteplan_svg_ref };
}
function unitType(row) {
  return { id: row.id, projectId: row.project_id, name: row.name, landAreaM2: row.land_area_m2, buildingAreaM2: row.building_area_m2, specs: row.specs_json ?? '' };
}
function milestone(row) {
  return {
    id: row.id, order: row.order_no, name: row.name, weightPercent: row.weight_percent,
    progressPercent: row.progress_percent, status: row.status, approvalStatus: 'approved',
    plannedStart: row.planned_start ?? '', plannedEnd: row.planned_end ?? '',
    actualEnd: row.actual_end ?? undefined, notes: row.notes ?? '', subItems: row.sub_items_json ?? [],
  };
}
const unitIncludes = [
  'project', 'cluster', 'unitType',
  { association: 'supervisor', attributes: ['id', 'name'] },
  { association: 'marketing', attributes: ['id', 'name', 'phone'] },
  { association: 'milestones', separate: true, order: [['order_no', 'ASC']] },
  { association: 'buyers', attributes: ['id', 'user_id'], through: { attributes: [] }, include: [{ association: 'user', attributes: ['id', 'name', 'phone'] }] },
];
function unit(row, req, proposals = []) {
  let buyers = row.buyers ?? [];
  const role = req.actor.role.code;
  if (role === 'buyer') buyers = buyers.filter(item => item.user_id === req.actor.id);
  if (role === 'field_supervisor') buyers = [];
  const safeBuyers = ['buyer', 'admin', 'pm', 'marketing'].includes(role) ? buyers : [];
  const stages = (row.milestones ?? []).map(stage => {
    const original = milestone(stage);
    const proposal = canInspect(req) && proposals.find(update => update.milestone_id === stage.id && (role !== 'field_supervisor' || update.submitted_by === req.actor.id));
    if (!proposal) return original;
    return { ...original, approvalStatus: proposal.approval_status, pmComment: proposal.approvals?.[0]?.comment, proposedProgress: proposal.progress_percent };
  });
  return {
    id: row.id, code: row.code, projectId: row.project_id, projectName: row.project?.name ?? '',
    clusterId: row.cluster_block_id, clusterName: row.cluster?.cluster_name ?? '', blockName: row.cluster?.block_name ?? '',
    unitTypeId: row.unit_type_id, unitType: row.unitType?.name ?? '', landAreaM2: row.unitType?.land_area_m2 ?? 0,
    buildingAreaM2: row.unitType?.building_area_m2 ?? 0, buyerIds: safeBuyers.map(buyer => buyer.user_id),
    buyerName: safeBuyers.map(buyer => buyer.user.name).join(', '),
    buyerPhone: ['buyer', 'admin', 'marketing'].includes(role) ? decrypt(safeBuyers[0]?.user?.phone) : '',
    marketingId: row.marketing_id, marketingName: row.marketing?.name ?? '', marketingWhatsapp: decrypt(row.marketing?.phone),
    supervisorId: row.supervisor_id, supervisorName: row.supervisor?.name ?? '', contractorName: row.contractor_name ?? '',
    overallProgress: row.overall_progress, plannedProgress: row.planned_progress,
    currentStageName: (stages.find(stage => stage.status === 'in_progress') ?? stages.find(stage => stage.status === 'pending') ?? stages.at(-1))?.name ?? '',
    estimatedHandover: row.estimated_handover ?? '', scheduleStatus: row.schedule_status,
    delayDays: row.delay_days, lastUpdatedAt: row.last_progress_at ?? row.created_at,
    timezone: row.project?.timezone ?? 'Asia/Jakarta', latitude: row.latitude, longitude: row.longitude,
    coordinate: coord(row, row.project), heroImageUrl: '',
    milestones: stages, saleType: row.sale_type,
    handover: {
      unitId: row.id, scheduledDate: row.estimated_handover ?? '', signed: Boolean(row.bast_signed_at),
      signedAt: row.bast_signed_at ?? undefined, signerName: row.bast_signer_name ?? undefined,
      bastNumber: row.bast_number ?? undefined, notes: row.bast_notes ?? undefined,
    },
  };
}
function media(row) {
  return {
    id: row.id, unitId: row.unit_id, unitCode: row.unit?.code ?? '', milestoneId: row.milestone_id,
    milestoneName: row.milestone?.name ?? '', progressUpdateId: row.progress_update_id,
    mediaType: row.media_type, imageUrl: url('/media/' + row.id + '/download'), caption: row.caption ?? '',
    takenAt: row.taken_at, takenTimeWib: new Intl.DateTimeFormat('id-ID', {
      timeZone: row.unit?.project?.timezone || 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
    }).format(row.taken_at),
    takenBy: row.uploader?.name ?? '', coordinate: coord(row), approvalStatus: row.approval_status,
  };
}
function approval(row) {
  return {
    id: row.id, unitId: row.unit_id, projectId: row.unit?.project_id, unitCode: row.unit?.code,
    milestoneId: row.milestone_id, milestoneName: row.milestone?.name, submittedBy: row.submitter?.name,
    progressPercent: row.progress_percent, previousProgress: row.previous_progress, updateDate: row.update_date,
    notes: row.notes ?? '', approvalStatus: row.approval_status, comment: row.approvals?.[0]?.comment,
    subItemIdsCompleted: (row.sub_items_json ?? []).filter(item => item.completed).map(item => item.id),
    media: (row.media ?? []).map(media),
  };
}
function notification(row) {
  return {
    id: row.id, title: row.title, body: row.body, category: row.category, createdAt: row.created_at,
    read: Boolean(row.read_at), unitId: row.unit_id ?? undefined, projectId: row.project_id ?? undefined,
    severity: row.severity,
  };
}
function auditEntry(row) {
  return {
    id: row.id, actorId: row.actor_id, actorName: row.actor?.name ?? 'Sistem', action: row.action,
    entityName: row.entity_name, entityId: row.entity_id, projectId: row.project_id,
    before: row.before_json, after: row.after_json, createdAt: row.created_at,
  };
}

module.exports = { url, coord, profile, project, cluster, unitType, milestone, unitIncludes, unit, media, approval, notification, auditEntry };
