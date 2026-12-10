const { z, id, date, line, note, filters } = require('../services/http');
const { allow } = require('../services/access');
const { upload } = require('../services/uploads');
const documents = require('../controllers/documents');
const payments = require('../controllers/payments');
const tickets = require('../controllers/tickets');
const visits = require('../controllers/visits');
const { confirmHandover } = require('../controllers/handover');
const communications = require('../controllers/communications');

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
function registerDocuments(route) {
  const schema = z.object({ projectId: id, unitId: id.optional(), category, title: line() });
  const query = filters.extend({ category: category.optional(), archived: z.enum(['true', 'false']).optional() });
  route('get', '/documents', { summary: 'Daftar dokumen proyek atau unit', middleware: docReader, query }, documents.listDocuments);
  route('post', '/documents', {
    summary: 'Unggah dokumen proyek atau unit', input: schema, middleware: [...adminPM, upload(10)], multipart: true, file: 'file',
  }, documents.uploadDocument);
  route('patch', '/documents/:id', { summary: 'Verifikasi atau arsipkan dokumen', middleware: adminPM,
    input: z.object({ verified: z.boolean().optional(), archived: z.boolean().optional() }),
  }, documents.updateDocument);
  route('get', '/documents/:id/download', { summary: 'Unduh dokumen yang diizinkan', middleware: docReader, binary: true }, documents.downloadDocument);
}

function registerPayments(route) {
  const status = z.enum(['paid', 'upcoming', 'due_soon']);
  const party = z.enum(['buyer', 'contractor']);
  const input = z.object({ unitId: id, terminNumber: z.number().int().min(1).max(100), label: line(), dueDate: date,
    amount: z.number().min(0).max(1e13).multipleOf(0.01), status, party: party.default('buyer'), linkedMilestoneId: id.nullable().optional() });
  route('get', '/payments', { summary: 'Daftar termin dan progres tervalidasi', query: filters.extend({ party: party.optional(), status: status.optional() }), middleware: finance }, payments.listPayments);
  for (const method of ['post', 'put']) {
    route(method, '/payments' + (method === 'put' ? '/:id' : ''), {
      summary: 'Simpan termin dan status pembayaran', middleware: [allow('admin', 'finance')], input,
    }, payments.writePayment);
  }
  for (const kind of ['invoice', 'receipt']) {
    const path = '/payments/:id/' + kind;
    route('get', path, { summary: 'Unduh PDF ' + kind, middleware: finance, binary: true }, payments.downloadPaymentFile(kind));
    route('put', path, {
      summary: 'Unggah PDF ' + kind, middleware: [allow('admin', 'finance'), upload(10)], multipart: true, file: 'file',
    }, payments.uploadPaymentFile(kind));
  }
}

function registerTickets(route) {
  const query = filters.extend({ status: complaintStatus.optional(), type: z.enum(['complaint', 'defect']).optional() });
  const schema = z.object({ unitId: id, category: z.enum(['Kualitas Bangunan', 'Jadwal Progres', 'Dokumen', 'Lainnya']),
    title: line(), description: line(5000), priority: z.enum(['low', 'medium', 'high']).default('medium'), targetDate: date.optional() });
  route('get', '/tickets', { summary: 'Daftar tiket komplain dan defect yang diizinkan', query, middleware: ticketReaders }, tickets.listTickets);
  route('post', '/tickets', { summary: 'Ajukan komplain dengan foto opsional', middleware: [...buyer, upload(10)],
    input: schema, multipart: true, jsonAlso: true, file: 'file',
  }, tickets.createTicket);
  route('patch', '/tickets/:id', { summary: 'Tetapkan PIC, balas, atau perbarui status tiket', middleware: adminPM,
    input: z.object({ assignedTo: z.string().trim().max(160).optional(), status: complaintStatus.optional(), reply: note.optional(), targetDate: date.optional() }),
  }, tickets.updateTicket);
  route('get', '/tickets/:id/photo', { summary: 'Ambil foto lampiran tiket', middleware: ticketReaders, binary: true }, tickets.downloadTicketPhoto);
}

function registerVisits(route) {
  const readers = [allow('buyer', 'admin', 'pm', 'marketing')];
  const query = filters.extend({ status: visitStatus.optional() });
  route('get', '/site-visits', { summary: 'Daftar permintaan kunjungan lokasi', middleware: readers, query }, visits.listVisits);
  const input = z.object({
    unitId: id, visitDate: date,
    timeSlot: z.string().regex(/^(09:00 - 11:00|13:00 - 15:00|15:00 - 17:00)( WIB| WITA| WIT)?$/),
    visitorCount: z.number().int().min(1).max(20), notes: note.default(''),
  });
  route('post', '/site-visits', { summary: 'Minta jadwal kunjungan untuk unit buyer', middleware: buyer, input }, visits.requestVisit);
  route('patch', '/site-visits/:id', { summary: 'Konfirmasi atau batalkan permintaan kunjungan', middleware: visitStaff,
    input: z.object({ status: z.enum(['confirmed', 'cancelled']) }),
  }, visits.updateVisit);
}

function operationsRoutes(route) {
  registerDocuments(route);
  registerPayments(route);
  registerTickets(route);
  registerVisits(route);

  route('post', '/units/:unitId/handover', { summary: 'Konfirmasi serah terima buyer dan terbitkan BAST', middleware: buyer,
    input: z.object({ signerName: line(), handoverDate: date, notes: note.default('') }),
  }, confirmHandover);
  const announcer = [allow('admin', 'pm', 'marketing')];
  route('get', '/announcements/channels', { summary: 'Daftar kanal pengumuman yang tersedia', middleware: announcer }, communications.listAnnouncementChannels);
  const input = z.object({ audience: z.enum(['all', 'project', 'cluster', 'unit']),
    projectId: id.optional(), clusterId: id.optional(), unitId: id.optional(), title: line(), body: line(5000), channels: z.array(channel).min(1).max(4) });
  route('post', '/announcements', { summary: 'Kirim pengumuman buyer berdasarkan cakupan audiens', middleware: announcer, input }, communications.createAnnouncement);
  route('get', '/notifications', { summary: 'Daftar notifikasi milik pengguna', query: filters.extend({ unread: z.enum(['true', 'false']).optional() }) }, communications.listNotifications);
  route('post', '/notifications/read-all', { summary: 'Tandai semua notifikasi akun sudah dibaca', query: filters }, communications.markNotificationsRead);
}

module.exports = { operationsRoutes };
