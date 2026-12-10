const { randomUUID } = require('node:crypto');
const { db, models: m } = require('../models');
const { z, Op, id, date, line, note, filters, page, list, send, ensure, today, dayAdd, order, match, range } = require('../services/http');
const { allow, audit, findUnit, unitJoin, unitWhere, projectAccess } = require('../services/access');
const { notify, unitBuyers, projectStaff, channels } = require('../services/delivery');
const { upload, mime, stored, withFile } = require('../services/uploads');
const storage = require('../config/storage');
const dto = require('../services/dto');
const { fetchUnit } = require('./master');
const { bastPdf } = require('../services/reports');

const buyer = [allow('buyer')];
const adminPM = [allow('admin', 'pm')];
const visitStaff = [allow('admin', 'pm', 'marketing')];
const docReader = [allow('admin', 'pm', 'owner', 'finance', 'buyer')];
const finance = [allow('admin', 'finance', 'buyer')];
const ticketReaders = [allow('admin', 'pm', 'buyer')];
const category = z.enum(['SPR', 'PPJB', 'Denah', 'PBG', 'Sertifikat', 'BAST']);
const complaintStatus = z.enum(['open', 'in_progress', 'resolved']);
const visitStatus = z.enum(['requested', 'confirmed', 'cancelled']);
const channel = z.enum(['in_app', 'email', 'push', 'whatsapp']);
const queryUnit = query => ({
  ...(query.unitId && { id: query.unitId }), ...(query.projectId && { project_id: query.projectId }),
});
function scopedDocuments(req) {
  const query = req.queryInput || {};
  const buyer = req.actor.role.code === 'buyer';
  return { [Op.and]: [
    ...(req.scope.projects ? [{ project_id: req.scope.projects }] : []),
    ...(buyer ? [{ verified: true, archived: false, [Op.or]: [
      { unit_id: req.scope.units },
      { unit_id: null, category: ['PBG', 'Denah'] },
    ] }] : []),
    {
      ...(query.projectId && { project_id: query.projectId }), ...(query.unitId && { unit_id: query.unitId }),
      ...(query.category && { category: query.category }), ...(query.archived && { archived: query.archived === 'true' }),
      ...match(query, ['title']),
    },
  ] };
}
function documentDto(row) {
  return { id: row.id, unitId: row.unit_id, projectId: row.project_id, unitCode: row.unit?.code,
    projectName: row.project?.name, category: row.category, title: row.title, fileSize: row.file_size + ' B',
    fileSizeBytes: row.file_size, uploadedAt: row.created_at, verified: row.verified, archived: row.archived,
    fileUrl: dto.url('/documents/' + row.id + '/download') };
}
function documents(route) {
  const schema = z.object({ projectId: id, unitId: id.optional(), category, title: line() });
  const query = filters.extend({ category: category.optional(), archived: z.enum(['true', 'false']).optional() });
  route('get', '/documents', { summary: 'Daftar dokumen proyek atau unit', middleware: docReader, query }, async (req, res) => {
    const result = await m.documents.findAndCountAll({
      where: scopedDocuments(req), include: ['unit', 'project'], ...page(req.queryInput),
      order: order(req.queryInput, { uploadedAt: 'created_at', title: 'title' }, [['created_at', 'DESC'], ['id', 'DESC']]),
    });
    return list(res, result.rows, result.count, req.queryInput, documentDto);
  });
  route('post', '/documents', {
    summary: 'Unggah dokumen proyek atau unit', input: schema, middleware: [...adminPM, upload(10)], multipart: true, file: 'file',
  }, async (req, res) => {
    const value = req.input;
    projectAccess(req, value.projectId);
    ensure(await m.projects.findByPk(value.projectId), 404, 'Proyek tidak ditemukan.');
    if (value.unitId) {
      const unit = await findUnit(req, value.unitId);
      ensure(unit.project_id === value.projectId, 422, 'Unit tidak sesuai proyek.');
    }
    ensure(req.file, 422, 'Unggah berkas dokumen.');
    const file = await stored('documents', req.file.buffer, mime.document);
    const row = await withFile(file, () => db.transaction(async transaction => {
      const item = await m.documents.create({
        project_id: value.projectId, unit_id: value.unitId, category: value.category, title: value.title,
        storage_key: file.key, content_type: file.type, file_size: file.size, uploaded_by: req.actor.id,
      }, { transaction });
      await audit(req, 'upload', 'document', item, transaction, null, documentDto(item));
      return item;
    }));
    return send(res, documentDto(row), { status: 201 });
  });
  route('patch', '/documents/:id', { summary: 'Verifikasi atau arsipkan dokumen', middleware: adminPM,
    input: z.object({ verified: z.boolean().optional(), archived: z.boolean().optional() }),
  }, async (req, res) => {
    const row = await db.transaction(async transaction => {
      const item = await m.documents.findOne({ where: { [Op.and]: [{ id: req.params.id }, scopedDocuments(req)] }, lock: true, transaction });
      ensure(item, 404, 'Dokumen tidak ditemukan.');
      const before = documentDto(item);
      await item.update(req.input, { transaction });
      await audit(req, 'update', 'document', item, transaction, before, documentDto(item));
      return item;
    });
    return send(res, documentDto(row));
  });
  route('get', '/documents/:id/download', { summary: 'Unduh dokumen yang diizinkan', middleware: docReader, binary: true }, async (req, res) => {
    const row = await m.documents.findOne({ where: { [Op.and]: [{ id: req.params.id }, scopedDocuments(req)] }, include: ['unit', 'project'] });
    ensure(row?.storage_key, 404, 'Dokumen tidak ditemukan.');
    const ext = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[row.content_type];
    return storage.download(req, res, row.storage_key, row.content_type, row.category + '-' + row.id + '.' + ext);
  });
}
function paymentDto(row) {
  return { id: row.id, unitId: row.unit_id, unitCode: row.unit.code, terminNumber: row.termin_number,
    label: row.label, dueDate: row.due_date, amount: Number(row.amount), status: row.status, party: row.party,
    linkedMilestone: row.milestone?.name ?? '', linkedMilestoneId: row.linked_milestone, validatedProgress: row.milestone?.progress_percent ?? row.unit.overall_progress,
    invoiceUrl: row.invoice_key ? dto.url('/payments/' + row.id + '/invoice') : null,
    receiptUrl: row.receipt_key ? dto.url('/payments/' + row.id + '/receipt') : null };
}
function paymentWhere(req) {
  const query = req.queryInput || {};
  return {
    ...(req.actor.role.code === 'buyer' ? { party: 'buyer' } : query.party ? { party: query.party } : {}),
    ...(query.status && { status: query.status }), ...match(query, ['label']),
  };
}
function payments(route) {
  const status = z.enum(['paid', 'upcoming', 'due_soon']);
  const party = z.enum(['buyer', 'contractor']);
  const input = z.object({ unitId: id, terminNumber: z.number().int().min(1).max(100), label: line(), dueDate: date,
    amount: z.number().min(0).max(1e13).multipleOf(0.01), status, party: party.default('buyer'), linkedMilestoneId: id.nullable().optional() });
  route('get', '/payments', { summary: 'Daftar termin dan progres tervalidasi', query: filters.extend({ party: party.optional(), status: status.optional() }), middleware: finance }, async (req, res) => {
    const query = req.queryInput;
    const result = await m.payment_termins.findAndCountAll({
      where: paymentWhere(req), include: [unitJoin(req, queryUnit(query)), 'milestone'], ...page(query),
      order: order(query, { dueDate: 'due_date', status: 'status' }, [['due_date', 'ASC'], ['id', 'ASC']]),
    });
    return list(res, result.rows, result.count, query, paymentDto);
  });
  for (const method of ['post', 'put']) {
    route(method, '/payments' + (method === 'put' ? '/:id' : ''), {
      summary: 'Simpan termin dan status pembayaran', middleware: [allow('admin', 'finance')], input,
    }, async (req, res) => {
      const value = req.input;
      const id = await db.transaction(async transaction => {
        const unit = await findUnit(req, value.unitId, { transaction, lock: true });
        if (value.linkedMilestoneId) ensure(await m.milestones.findOne({
          where: { id: value.linkedMilestoneId, unit_id: unit.id }, transaction,
        }), 422, 'Milestone termin tidak sesuai unit.');
        const previous = req.params.id ? await m.payment_termins.findOne({
          where: { id: req.params.id, unit_id: unit.id }, lock: true, transaction,
        }) : null;
        if (req.params.id) ensure(previous, 404, 'Termin tidak ditemukan.');
        const values = { unit_id: unit.id, termin_number: value.terminNumber, label: value.label, due_date: value.dueDate,
          amount: value.amount, status: value.status, party: value.party, linked_milestone: value.linkedMilestoneId };
        const before = previous?.toJSON();
        const saved = previous ? await previous.update(values, { transaction }) : await m.payment_termins.create(values, { transaction });
        await audit(req, previous ? 'update_payment' : 'create_payment', 'unit', unit, transaction, before, saved.toJSON());
        return saved.id;
      });
      const row = await m.payment_termins.findByPk(id, { include: ['unit', 'milestone'] });
      return send(res, paymentDto(row), { status: method === 'post' ? 201 : 200 });
    });
  }
  for (const kind of ['invoice', 'receipt']) {
    const key = kind + '_key';
    const path = '/payments/:id/' + kind;
    route('get', path, { summary: 'Unduh PDF ' + kind, middleware: finance, binary: true }, async (req, res) => {
      const row = await m.payment_termins.findOne({ where: { id: req.params.id, ...paymentWhere(req) }, include: [unitJoin(req)] });
      ensure(row?.[key], 404, 'Berkas termin tidak ditemukan.');
      return storage.download(req, res, row[key], 'application/pdf', kind + '-' + row.termin_number + '.pdf');
    });
    route('put', path, {
      summary: 'Unggah PDF ' + kind, middleware: [allow('admin', 'finance'), upload(10)], multipart: true, file: 'file',
    }, async (req, res) => {
      ensure(req.file, 422, 'Unggah berkas PDF.');
      const item = await m.payment_termins.findOne({ where: { id: req.params.id }, include: [unitJoin(req)] });
      ensure(item, 404, 'Termin tidak ditemukan.');
      const file = await stored('payments', req.file.buffer, ['application/pdf']);
      const previous = await withFile(file, () => db.transaction(async transaction => {
        const unit = await findUnit(req, item.unit_id, { transaction, lock: true });
        const row = await m.payment_termins.findByPk(item.id, { transaction, lock: true });
        const old = row[key];
        await row.update({ [key]: file.key }, { transaction });
        await audit(req, 'upload_' + kind, 'unit', unit, transaction, null, { paymentId: row.id });
        return old;
      }));
      if (previous) await storage.remove(previous).catch(() => {});
      return send(res, { fileUrl: dto.url(path.replace(':id', item.id)) });
    });
  }
}
function ticketDto(row) {
  return { id: row.id, unitId: row.unit_id, unitCode: row.unit.code, ticketCode: row.ticket_code,
    type: row.type, category: row.category, title: row.title || row.area, description: row.description,
    severity: row.severity, status: row.type === 'defect' ? { open: 'open', fixing: 'in_progress', verified: 'resolved' }[row.status] : row.status,
    priority: row.priority, createdAt: row.created_at, targetDate: row.target_date, assignedTo: row.assigned_to ?? '',
    photoUrl: row.photo_key ? dto.url('/tickets/' + row.id + '/photo') : undefined, lastReply: row.last_reply ?? undefined,
    overdue: !['resolved', 'verified'].includes(row.status) && row.target_date < today(row.unit.project?.timezone),
  };
}
function ticketVisibility(req) {
  if (req.actor.role.code === 'buyer') return { type: 'complaint', submitted_by: req.actor.id };
  return {};
}
function tickets(route) {
  const query = filters.extend({ status: complaintStatus.optional(), type: z.enum(['complaint', 'defect']).optional() });
  const schema = z.object({ unitId: id, category: z.enum(['Kualitas Bangunan', 'Jadwal Progres', 'Dokumen', 'Lainnya']),
    title: line(), description: line(5000), priority: z.enum(['low', 'medium', 'high']).default('medium'), targetDate: date.optional() });
  route('get', '/tickets', { summary: 'Daftar tiket komplain dan defect yang diizinkan', query, middleware: ticketReaders }, async (req, res) => {
    const query = req.queryInput;
    const states = { open: ['open'], in_progress: ['in_progress', 'fixing'], resolved: ['resolved', 'verified'] };
    const result = await m.tickets.findAndCountAll({
      where: { [Op.and]: [ticketVisibility(req), {
        ...(query.type && { type: query.type }), ...(query.status && { status: states[query.status] }), ...match(query, ['title', 'area', 'ticket_code', 'description']),
      }] }, include: [unitJoin(req, queryUnit(query), ['project'])], ...page(query),
      order: order(query, { targetDate: 'target_date', createdAt: 'created_at' }, [['created_at', 'DESC'], ['id', 'DESC']]),
    });
    return list(res, result.rows, result.count, query, ticketDto);
  });
  route('post', '/tickets', { summary: 'Ajukan komplain dengan foto opsional', middleware: [...buyer, upload(10)],
    input: schema, multipart: true, jsonAlso: true, file: 'file',
  }, async (req, res) => {
    const value = req.input;
    const initial = await findUnit(req, value.unitId);
    const photo = req.file ? await stored('complaints', req.file.buffer, mime.picture) : null;
    const ticket = await withFile(photo, () => db.transaction(async transaction => {
      const unit = await findUnit(req, initial.id, { transaction, lock: true });
      const project = await m.projects.findByPk(unit.project_id, { transaction });
      const due = dayAdd(today(project.timezone), { high: 2, medium: 5, low: 7 }[value.priority]);
      const row = await m.tickets.create({
        ticket_code: 'TKT-' + randomUUID().toUpperCase(), unit_id: unit.id, type: 'complaint', category: value.category,
        title: value.title, description: value.description, priority: value.priority, severity: 'minor', target_date: due,
        photo_key: photo?.key, photo_type: photo?.type, submitted_by: req.actor.id,
      }, { transaction });
      await audit(req, 'create_complaint', 'unit', unit, transaction, null, { ticketId: row.id });
      await notify(await projectStaff(unit.project_id, ['pm'], transaction), {
        key: 'complaint:' + row.id, title: 'Komplain ' + unit.code, body: value.title,
        projectId: unit.project_id, unitId: unit.id, category: 'ticket',
      }, transaction);
      row.unit = unit;
      row.unit.project = project;
      return row;
    }));
    return send(res, ticketDto(ticket), { status: 201 });
  });
  route('patch', '/tickets/:id', { summary: 'Tetapkan PIC, balas, atau perbarui status tiket', middleware: adminPM,
    input: z.object({ assignedTo: z.string().trim().max(160).optional(), status: complaintStatus.optional(), reply: note.optional(), targetDate: date.optional() }),
  }, async (req, res) => {
    const value = req.input;
    const result = await db.transaction(async transaction => {
      const row = await m.tickets.findOne({ where: { id: req.params.id }, include: [unitJoin(req, {}, ['project'])], transaction, lock: true });
      ensure(row, 404, 'Tiket tidak ditemukan.');
      const previous = ticketDto(row);
      const states = { open: 'open', in_progress: 'fixing', resolved: 'verified' };
      if (row.type === 'defect' && value.status) ensure(!row.unit.bast_signed_at, 409, 'Unit sudah diserahterimakan.');
      await row.update({
        ...(value.assignedTo !== undefined && { assigned_to: value.assignedTo }),
        ...(value.status && { status: row.type === 'defect' ? states[value.status] : value.status }),
        ...(value.reply && { last_reply: value.reply }), ...(value.targetDate && { target_date: value.targetDate }),
      }, { transaction });
      const next = ticketDto(row);
      await audit(req, 'update_ticket', 'unit', row.unit, transaction, previous, next);
      if (row.type === 'complaint' && (previous.status !== next.status || previous.lastReply !== next.lastReply)) {
        await notify([row.submitted_by], { key: 'ticket:' + randomUUID(), category: 'ticket', title: 'Tiket ' + row.ticket_code,
          body: value.reply || 'Status tiket diperbarui.', unitId: row.unit_id, projectId: row.unit.project_id }, transaction);
      }
      return next;
    });
    return send(res, result);
  });
  route('get', '/tickets/:id/photo', { summary: 'Ambil foto lampiran tiket', middleware: ticketReaders, binary: true }, async (req, res) => {
    const row = await m.tickets.findOne({ where: { id: req.params.id, ...ticketVisibility(req) }, include: [unitJoin(req)] });
    ensure(row?.photo_key, 404, 'Foto tidak ditemukan.');
    return storage.download(req, res, row.photo_key, row.photo_type);
  });
}
function visitDto(row) {
  return { id: row.id, unitId: row.unit_id, unitCode: row.unit.code, buyerName: row.buyer.user.name, visitDate: row.visit_date,
    timeSlot: row.time_slot, visitorCount: row.visitor_count, notes: row.notes ?? '', status: row.status };
}
function visits(route) {
  const people = { association: 'buyer', include: [{ association: 'user', attributes: ['id', 'name'] }] };
  const readers = [allow('buyer', 'admin', 'pm', 'marketing')];
  const query = filters.extend({ status: visitStatus.optional() });
  route('get', '/site-visits', { summary: 'Daftar permintaan kunjungan lokasi', middleware: readers, query }, async (req, res) => {
    const query = req.queryInput;
    const result = await m.site_visits.findAndCountAll({
      where: {
        ...(req.actor.role.code === 'buyer' && { buyer_id: req.scope.buyerId || [] }),
        ...(query.status && { status: query.status }),
        ...((query.dateFrom || query.dateTo) && { visit_date: range(query.dateFrom, query.dateTo) }),
      }, include: [unitJoin(req, queryUnit(query)), people], ...page(query),
      order: order(query, { visitDate: 'visit_date' }, [['visit_date', 'ASC'], ['id', 'ASC']]),
    });
    return list(res, result.rows, result.count, query, visitDto);
  });
  const input = z.object({
    unitId: id, visitDate: date,
    timeSlot: z.string().regex(/^(09:00 - 11:00|13:00 - 15:00|15:00 - 17:00)( WIB| WITA| WIT)?$/),
    visitorCount: z.number().int().min(1).max(20), notes: note.default(''),
  });
  route('post', '/site-visits', { summary: 'Minta jadwal kunjungan untuk unit buyer', middleware: buyer, input }, async (req, res) => {
    const value = req.input;
    const row = await db.transaction(async transaction => {
      const unit = await findUnit(req, value.unitId, { transaction, lock: true });
      const project = await m.projects.findByPk(unit.project_id, { transaction });
      ensure(req.scope.buyerId && value.visitDate >= today(project.timezone), 422, 'Tanggal kunjungan tidak valid.');
      const label = { 'Asia/Jakarta': 'WIB', 'Asia/Makassar': 'WITA', 'Asia/Jayapura': 'WIT' }[project.timezone];
      const slot = value.timeSlot.replace(/ (?:WIB|WITA|WIT)$/, '') + ' ' + label;
      const previous = await m.site_visits.findOne({ where: {
        buyer_id: req.scope.buyerId, unit_id: unit.id, visit_date: value.visitDate, time_slot: slot, status: ['requested', 'confirmed'],
      }, transaction });
      ensure(!previous, 409, 'Permintaan kunjungan untuk jadwal ini sudah ada.');
      const visit = await m.site_visits.create({ unit_id: unit.id, buyer_id: req.scope.buyerId,
        visit_date: value.visitDate, time_slot: slot, visitor_count: value.visitorCount, notes: value.notes }, { transaction });
      await audit(req, 'request_visit', 'unit', unit, transaction, null, { visitId: visit.id });
      await notify(await projectStaff(unit.project_id, ['pm', 'marketing'], transaction), {
        key: 'visit:' + visit.id, title: 'Permintaan kunjungan ' + unit.code, body: value.visitDate + ' ' + slot,
        category: 'announcement', unitId: unit.id, projectId: unit.project_id,
      }, transaction);
      return visit;
    });
    return send(res, visitDto(await m.site_visits.findByPk(row.id, { include: [unitJoin(req), people] })), { status: 201 });
  });
  route('patch', '/site-visits/:id', { summary: 'Konfirmasi atau batalkan permintaan kunjungan', middleware: visitStaff,
    input: z.object({ status: z.enum(['confirmed', 'cancelled']) }),
  }, async (req, res) => {
    const result = await db.transaction(async transaction => {
      const row = await m.site_visits.findOne({ where: { id: req.params.id }, include: [unitJoin(req), people], lock: true, transaction });
      ensure(row, 404, 'Kunjungan tidak ditemukan.');
      const before = row.status;
      if (before === req.input.status) return visitDto(row);
      ensure(before !== 'cancelled', 409, 'Kunjungan sudah dibatalkan.');
      await row.update({ status: req.input.status }, { transaction });
      await audit(req, 'visit_status', 'unit', row.unit, transaction, { status: before }, { visitId: row.id, status: row.status });
      await notify([row.buyer.user.id], { key: 'visit:' + row.id + ':' + row.status, category: 'announcement',
        title: 'Status kunjungan ' + row.unit.code, body: row.status === 'confirmed' ? 'Kunjungan dikonfirmasi.' : 'Kunjungan dibatalkan.',
        projectId: row.unit.project_id, unitId: row.unit_id }, transaction);
      return visitDto(row);
    });
    return send(res, result);
  });
}
function operationsRoutes(route) {
  documents(route);
  payments(route);
  tickets(route);
  visits(route);

  route('post', '/units/:unitId/handover', { summary: 'Konfirmasi serah terima buyer dan terbitkan BAST', middleware: buyer,
    input: z.object({ signerName: line(), handoverDate: date, notes: note.default('') }),
  }, async (req, res) => {
    const value = req.input;
    const now = new Date();
    let file;
    try {
      await db.transaction(async transaction => {
        const unit = await findUnit(req, req.params.unitId, { lock: true, transaction });
        if (unit.bast_signed_at) {
          ensure(unit.bast_signer_id === req.actor.id && unit.bast_signer_name.normalize('NFKC').toLowerCase() === value.signerName.normalize('NFKC').toLowerCase() &&
            unit.bast_signed_date === value.handoverDate && unit.bast_notes === value.notes, 409, 'Unit sudah diserahterimakan.');
          return;
        }
        ensure(unit.overall_progress === 100, 409, 'Progres unit belum 100% dan disetujui.');
        const pending = await m.tickets.count({ where: { unit_id: unit.id, type: 'defect', status: { [Op.ne]: 'verified' } }, transaction });
        ensure(!pending, 409, 'Defect masih harus diperbaiki.');
        const project = await m.projects.findByPk(unit.project_id, { transaction });
        const day = today(project.timezone, now);
        ensure(value.handoverDate === day && value.signerName.normalize('NFKC').toLowerCase() === req.actor.name.normalize('NFKC').toLowerCase(),
          422, 'Gunakan nama akun buyer dan tanggal serah terima hari ini.');
        const number = 'BAST/' + day.slice(0, 4) + '/' + unit.id;
        await unit.update({ bast_signed_at: now, bast_number: number, bast_signer_name: req.actor.name, bast_signer_id: req.actor.id,
          bast_signed_date: day, bast_notes: value.notes }, { transaction });
        const output = await bastPdf(unit, project);
        file = await stored('bast', output, ['application/pdf']);
        await m.documents.create({ unit_id: unit.id, project_id: unit.project_id, category: 'BAST',
          title: 'Berita Acara Serah Terima ' + unit.code, storage_key: file.key, content_type: file.type, file_size: file.size,
          verified: true, uploaded_by: req.actor.id }, { transaction });
        await audit(req, 'handover', 'unit', unit, transaction, null, { bastNumber: number, handoverDate: day });
        await notify(await unitBuyers(unit.id, transaction), { key: 'handover:' + unit.id, category: 'handover',
          title: 'Serah terima ' + unit.code, body: 'BAST tersedia pada dokumen unit.', unitId: unit.id, projectId: unit.project_id }, transaction);
      });
    } catch (error) {
      if (file) await storage.remove(file.key).catch(() => {});
      throw error;
    }
    return send(res, await fetchUnit(req, req.params.unitId));
  });
  const announcer = [allow('admin', 'pm', 'marketing')];
  route('get', '/announcements/channels', { summary: 'Daftar kanal pengumuman yang tersedia', middleware: announcer }, (req, res) => send(res, channels()));
  const input = z.object({ audience: z.enum(['all', 'project', 'cluster', 'unit']),
    projectId: id.optional(), clusterId: id.optional(), unitId: id.optional(), title: line(), body: line(5000), channels: z.array(channel).min(1).max(4) });
  route('post', '/announcements', { summary: 'Kirim pengumuman buyer berdasarkan cakupan audiens', middleware: announcer, input }, async (req, res) => {
    const value = req.input;
    const selected = [...new Set(value.channels)];
    ensure(selected.every(item => channels().includes(item)), 422, 'Kanal pengumuman belum tersedia.');
    ensure(value.audience === 'all' || value.projectId, 422, 'Pilih proyek tujuan.');
    if (value.audience === 'cluster') ensure(value.clusterId, 422, 'Pilih cluster tujuan.');
    if (value.audience === 'unit') ensure(value.unitId, 422, 'Pilih unit tujuan.');
    if (value.projectId && value.audience !== 'all') projectAccess(req, value.projectId);
    const result = await db.transaction(async transaction => {
      const units = await m.units.findAll({ where: unitWhere(req, {
        ...(value.audience !== 'all' && { project_id: value.projectId }),
        ...(value.audience === 'cluster' && { cluster_block_id: value.clusterId }),
        ...(value.audience === 'unit' && { id: value.unitId }),
      }), attributes: ['id'], transaction });
      const mappings = await m.unit_buyers.findAll({ where: { unit_id: units.map(unit => unit.id) }, attributes: ['buyer_id'], transaction });
      const mapped = await m.buyers.findAll({
        where: { id: [...new Set(mappings.map(row => row.buyer_id))] }, attributes: ['user_id'],
        include: [{ association: 'user', required: true, attributes: [], where: { is_active: true } }], transaction,
      });
      ensure(mapped.length, 422, 'Tidak ada buyer aktif dalam audiens ini.');
      const row = await m.announcements.create({
        ...(value.audience !== 'all' && { project_id: value.projectId }),
        ...(value.audience === 'cluster' && { cluster_id: value.clusterId }), ...(value.audience === 'unit' && { unit_id: value.unitId }),
        title: value.title, body: value.body, sent_by: req.actor.id, channels: selected, audience_count: mapped.length,
      }, { transaction });
      await notify(mapped.map(item => item.user_id), { key: 'announcement:' + row.id, category: 'announcement', title: value.title, body: value.body,
        channels: selected, projectId: row.project_id, unitId: row.unit_id }, transaction);
      await audit(req, 'send', 'announcement', row, transaction, null, { audience: value.audience, audienceCount: mapped.length, channels: selected });
      return { id: row.id, audienceCount: mapped.length, channels: selected };
    });
    return send(res, result, { status: 201 });
  });
  route('get', '/notifications', { summary: 'Daftar notifikasi milik pengguna', query: filters.extend({ unread: z.enum(['true', 'false']).optional() }) }, async (req, res) => {
    const query = req.queryInput;
    const result = await m.notifications.findAndCountAll({ where: {
      user_id: req.actor.id, ...(query.projectId && { project_id: query.projectId }),
      ...(query.unread && { read_at: query.unread === 'true' ? null : { [Op.ne]: null } }),
    }, ...page(query), order: order(query, { createdAt: 'created_at' }, [['created_at', 'DESC'], ['id', 'DESC']]) });
    return list(res, result.rows, result.count, query, dto.notification);
  });
  route('post', '/notifications/read-all', { summary: 'Tandai semua notifikasi akun sudah dibaca', query: filters }, async (req, res) => {
    const query = req.queryInput;
    await m.notifications.update({ read_at: new Date() }, { where: { user_id: req.actor.id, read_at: null } });
    const result = await m.notifications.findAndCountAll({ where: { user_id: req.actor.id }, ...page(query), order: [['created_at', 'DESC'], ['id', 'DESC']] });
    return list(res, result.rows, result.count, query, dto.notification);
  });
}
module.exports = { operationsRoutes };
