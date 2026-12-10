const multer = require('multer');
const { allow } = require('../services/access');
const { z, id, date, timezone, roles, line, note, filters } = require('../services/http');
const { phone, email } = require('../validators/account');
const { createCatalogHandlers } = require('../controllers/catalog');
const units = require('../controllers/units');
const users = require('../controllers/users');
const templates = require('../controllers/templates');
const assignments = require('../controllers/assignments');
const { importUnits } = require('../controllers/unit-import');

const admin = [allow('admin')];
const adminPM = [allow('admin', 'pm')];
const nullableId = z.union([id, z.literal('').transform(() => null), z.null()]);
const point = {
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
};
const textOptional = (max = 160) => z.string().trim().max(max).nullable().optional();
const projectBody = z.object({ code: line(60), name: line(), address: line(255), timezone: timezone.default('Asia/Jakarta'), ...point });
const clusterBody = z.object({ projectId: id, clusterName: line(100), blockName: line(100), siteplanSvgRef: textOptional(500) });
const typeBody = z.object({ projectId: id, name: line(100), landAreaM2: z.number().positive().max(1e7), buildingAreaM2: z.number().positive().max(1e7), specs: note.optional() });
const unitBody = z.object({
  code: line(60), projectId: id, clusterId: id, unitTypeId: id, templateId: nullableId.optional(),
  estimatedHandover: date.nullable().optional(), saleType: z.enum(['cash', 'kpr', 'inhouse', 'available']).optional(), ...point,
});
const templateIdentity = z.object({ projectId: id, unitTypeId: id, name: line() });
const templateBody = templateIdentity.extend({
  items: z.array(z.object({ name: line(), weightPercent: z.number().positive().max(100).multipleOf(0.01), checklist: z.array(line()).max(80) }))
    .min(1).max(50).refine(items => items.reduce((sum, item) => sum + Math.round(item.weightPercent * 100), 0) === 10000, 'Total bobot harus 100%.'),
});
const userBody = z.object({
  name: line(), email, phone: phone.optional(), role: roles, projectIds: z.array(id).max(100).default([]),
  active: z.boolean().default(true), password: z.string().min(12).max(72).refine(value => Buffer.byteLength(value) <= 72).optional(),
});
const unitFilters = filters.extend({
  status: z.enum(['on_track', 'delayed', 'completed', 'not_started']).optional(),
  scheduleStatus: z.enum(['on_track', 'delayed', 'completed', 'not_started']).optional(),
  supervisorId: id.optional(), supervisorName: textOptional(), contractor: textOptional(), contractorName: textOptional(),
  blockName: textOptional(100), clusterName: textOptional(100), role: roles.optional(),
});

function masterRoutes(route) {
  for (const [name, schema] of [
    ['projects', projectBody],
    ['clusters', clusterBody],
    ['unit-types', typeBody],
  ]) {
    const { listCatalog, getCatalog, writeCatalog } = createCatalogHandlers(name);
    route('get', '/' + name, { summary: 'Daftar ' + name, query: filters }, listCatalog);
    route('get', '/' + name + '/:id', { summary: 'Detail ' + name }, getCatalog);
    for (const method of ['post', 'put', 'delete']) {
      route(method, '/' + name + (method === 'post' ? '' : '/:id'), {
        summary: method.toUpperCase() + ' ' + name, middleware: admin, ...(method !== 'delete' && { input: schema }),
      }, writeCatalog);
    }
  }

  route('get', '/units', { summary: 'Daftar unit sesuai cakupan akun', query: unitFilters }, units.listUnits);
  route('get', '/units/:id', { summary: 'Detail unit dan milestone' }, units.getUnit);
  route('post', '/units', { summary: 'Buat unit dan terapkan template', middleware: admin, input: unitBody }, units.createUnit);
  route('put', '/units/:id', { summary: 'Ubah master unit', middleware: admin, input: unitBody }, units.updateUnit);
  route('delete', '/units/:id', { summary: 'Hapus unit yang belum memiliki transaksi', middleware: admin }, units.deleteUnit);

  userRoutes(route);
  templateRoutes(route);
  assignmentRoutes(route);
  importRoutes(route);
}

function userRoutes(route) {
  const userFilters = filters.extend({ role: roles.optional(), active: z.enum(['true', 'false']).optional() });
  const rolesRead = [allow('admin', 'pm')];
  route('get', '/roles', { summary: 'Daftar peran pengguna', middleware: admin }, users.listRoles);
  route('get', '/users', { summary: 'Daftar pengguna', middleware: rolesRead, query: userFilters }, users.listUsers);
  route('get', '/users/:id', { summary: 'Detail akun pengguna', middleware: admin }, users.getUser);
  for (const method of ['post', 'put', 'delete']) {
    route(method, '/users' + (method === 'post' ? '' : '/:id'), {
      summary: method === 'delete' ? 'Nonaktifkan pengguna dan cabut sesi' : 'Simpan pengguna dan akses proyek',
      middleware: admin, ...(method !== 'delete' && { input: userBody }),
    }, users.writeUser);
  }
}

function templateRoutes(route) {
  const name = '/milestone-templates';
  const querySchema = filters.extend({ unitTypeId: id.optional() });
  route('get', name, { summary: 'Daftar template milestone', middleware: adminPM, query: querySchema }, templates.listTemplates);
  route('get', name + '/:id', { summary: 'Detail template milestone', middleware: adminPM }, templates.getTemplate);
  for (const [method, suffix, input] of [['post', '', templateBody], ['put', '/:id', templateBody], ['delete', '/:id'], ['post', '/:id/duplicate', templateIdentity]]) {
    route(method, name + suffix, { summary: suffix.endsWith('duplicate') ? 'Duplikasi template' : method.toUpperCase() + ' template', middleware: admin, ...(input && { input }) }, templates.writeTemplate(method, suffix.endsWith('duplicate')));
  }
}

const assignInput = z.object({
  supervisorId: nullableId.optional(), contractorName: textOptional(), marketingId: nullableId.optional(),
  buyerIds: z.array(id).max(100).optional(), inviteChannel: z.enum(['email', 'whatsapp', '']).optional(),
});
function assignmentRoutes(route) {
  route('post', '/units/:id/assign', { summary: 'Atur petugas, kontraktor dan buyer unit', input: assignInput, middleware: adminPM }, assignments.assignUnit);
  route('post', '/units/assignments', {
    summary: 'Tetapkan pengawas dan kontraktor per blok', input: assignInput.omit({ buyerIds: true, inviteChannel: true }).extend({ clusterId: id }), middleware: adminPM,
  }, assignments.assignBlock);
  const baseline = z.object({ unitId: id.optional(), clusterId: id.optional(), milestoneOrder: z.number().int().min(1).max(50),
    plannedStart: date, plannedEnd: date }).refine(value => Boolean(value.unitId) !== Boolean(value.clusterId) && value.plannedStart <= value.plannedEnd, 'Pilih satu target dan rentang tanggal yang valid.');
  route('post', '/baseline-schedules', { summary: 'Simpan baseline milestone per unit/blok', input: baseline, middleware: adminPM }, assignments.saveBaseline);
}

function importRoutes(route) {
  const upload = multer({ limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 2 } }).single('file');
  const schema = z.object({ projectId: id, mode: z.enum(['preview', 'commit']) });
  route('post', '/units/import', {
    summary: 'Validasi dan konfirmasi impor unit Excel/CSV', middleware: [...admin, upload], input: schema, multipart: true, file: 'file',
  }, importUnits);
}

module.exports = { masterRoutes };
