const { z, filters, coordinates } = require('../services/http');
const { allow } = require('../services/access');
const { upload } = require('../services/uploads');
const { reportBody, defectBody } = require('../validators/field');
const field = require('../controllers/field');

const readers = [allow('field_supervisor', 'pm', 'admin', 'owner')];
const write = [allow('field_supervisor')];

function fieldRoutes(route) {
  route('get', '/field/daily-reports', {
    summary: 'Daftar laporan harian lapangan', middleware: readers, query: filters,
  }, field.listDailyReports);
  route('post', '/field/daily-reports', { summary: 'Buat laporan harian lapangan', middleware: write, input: reportBody }, field.createDailyReport);
  const defectStatus = z.enum(['open', 'fixing', 'verified']);
  const defectQuery = filters.extend({ status: defectStatus.optional(), severity: defectBody.shape.severity.optional() });
  route('get', '/field/defects', { summary: 'Daftar defect unit', middleware: readers, query: defectQuery }, field.listDefects);
  route('post', '/field/defects', {
    summary: 'Catat defect unit dengan foto opsional', middleware: [...write, upload(10)], input: defectBody, multipart: true, jsonAlso: true, file: 'file',
    decode: body => typeof body.coordinate === 'string' ? { ...body, coordinate: coordinates.parse(JSON.parse(body.coordinate)) } : body,
  }, field.createDefect);
  route('get', '/field/defects/:id/photo', { summary: 'Ambil foto defect', middleware: readers, binary: true }, field.downloadDefectPhoto);
  route('patch', '/field/defects/:id/status', {
    summary: 'Tetapkan status defect secara eksplisit', middleware: [allow('field_supervisor', 'pm', 'admin')], input: z.object({ status: defectStatus }),
  }, field.updateDefectStatus);
}

module.exports = { fieldRoutes };
