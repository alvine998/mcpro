const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const { models: m } = require('../models');
const { round } = require('./schedule');
const { today } = require('./http');

function pdf(draw, fixedDate) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4', margin: 48,
      info: fixedDate ? { CreationDate: fixedDate, ModDate: fixedDate } : {},
    });
    const buffers = [];
    doc.on('data', chunk => buffers.push(chunk));
    doc.once('error', reject);
    doc.once('end', () => resolve(Buffer.concat(buffers)));
    draw(doc);
    doc.end();
  });
}
function heading(doc, title, subtitle) {
  doc.fillColor('#357060').font('Helvetica-Bold').fontSize(11).text('MIDLAND BUILD TRACKER');
  doc.moveDown(0.5).fillColor('#17242b').fontSize(22).text(title);
  if (subtitle) doc.moveDown(0.4).font('Helvetica').fontSize(11).text(subtitle);
  doc.moveDown(1.6);
}
function fileResponse(res, buffer, type, name) {
  return res.set('Cache-Control', 'private, no-store').attachment(name).type(type).send(Buffer.from(buffer));
}
function bastPdf(unit, project) {
  return pdf(doc => {
    heading(doc, 'Berita Acara Serah Terima', unit.bast_number);
    doc.font('Helvetica').fontSize(11).text('Proyek ' + project.name);
    doc.moveDown().text('Unit ' + unit.code);
    doc.moveDown().text('Tanggal serah terima ' + unit.bast_signed_date);
    doc.moveDown().text('Buyer ' + unit.bast_signer_name);
    doc.moveDown().text('Dikonfirmasi melalui akun buyer pada ' + unit.bast_signed_at.toISOString() + '.');
    if (unit.bast_notes) doc.moveDown().text(unit.bast_notes);
  }, unit.bast_signed_at);
}
function metrics(units) {
  return {
    totalUnits: units.length,
    averageProgress: units.length ? round(units.reduce((sum, row) => sum + row.overall_progress, 0) / units.length) : 0,
    completedUnits: units.filter(row => row.schedule_status === 'completed').length,
    delayedUnits: units.filter(row => row.schedule_status === 'delayed').length,
  };
}
function portfolio(projects, units) {
  const grouped = Map.groupBy(units, unit => unit.project_id);
  return {
    projectCount: projects.length, ...metrics(units),
    projects: projects.map(project => ({
      projectId: project.id, projectName: project.name, projectCode: project.code,
      address: project.address, timezone: project.timezone, ...metrics(grouped.get(project.id) || []),
    })),
  };
}
async function weeklyPdf(projectId, zone = 'Asia/Jakarta') {
  const where = projectId ? { project_id: projectId } : {};
  const [projects, units] = await Promise.all([
    m.projects.findAll({ where: projectId ? { id: projectId } : {}, order: [['name', 'ASC']] }),
    m.units.findAll({ where, include: ['project'], order: [['delay_days', 'DESC'], ['code', 'ASC']] }),
  ]);
  const summary = portfolio(projects, units);
  return pdf(doc => {
    heading(doc, 'Laporan Mingguan Portofolio', today(zone));
    doc.fontSize(12).text(summary.projectCount + ' proyek | ' + summary.totalUnits + ' unit | ' + summary.averageProgress + '% rata-rata');
    doc.text(summary.completedUnits + ' selesai | ' + summary.delayedUnits + ' terlambat');
    doc.moveDown().font('Helvetica-Bold').text('Per proyek');
    for (const project of summary.projects) {
      doc.font('Helvetica').fontSize(10).text(project.projectName + ' | ' + project.totalUnits + ' unit | ' + project.averageProgress + '% | ' + project.delayedUnits + ' terlambat');
    }
    doc.moveDown().font('Helvetica-Bold').text('Unit terlambat');
    for (const unit of units.filter(row => row.schedule_status === 'delayed').slice(0, 10)) {
      doc.font('Helvetica').fontSize(10).text(unit.project.name + ' / ' + unit.code + ' | ' + (unit.contractor_name || '-') + ' | ' + unit.delay_days + ' hari');
    }
  });
}
function progressPdf(units) {
  return pdf(doc => {
    heading(doc, 'Laporan Progres Konstruksi', units.length + ' unit');
    for (const unit of units) {
      if (doc.y > 730) doc.addPage();
      doc.font('Helvetica-Bold').fontSize(10).text(unit.project.name + ' / ' + unit.code);
      doc.font('Helvetica').text('Aktual ' + unit.overall_progress + '% | Rencana ' + unit.planned_progress + '% | Keterlambatan ' + unit.delay_days + ' hari');
      doc.moveDown(0.6);
    }
  });
}
async function progressExcel(units) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Progres');
  sheet.columns = [
    { header: 'Proyek', key: 'project', width: 28 }, { header: 'Unit', key: 'unit', width: 18 },
    { header: 'Cluster', key: 'cluster', width: 24 }, { header: 'Blok', key: 'block', width: 16 },
    { header: 'Kontraktor', key: 'contractor', width: 26 }, { header: 'Aktual (%)', key: 'actual', width: 14 },
    { header: 'Rencana (%)', key: 'planned', width: 16 }, { header: 'Keterlambatan (hari)', key: 'delay', width: 24 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  for (const unit of units) sheet.addRow({
    project: unit.project.name, unit: unit.code, cluster: unit.cluster.cluster_name,
    block: unit.cluster.block_name, contractor: unit.contractor_name, actual: unit.overall_progress,
    planned: unit.planned_progress, delay: unit.delay_days,
  });
  return workbook.xlsx.writeBuffer();
}
module.exports = { fileResponse, bastPdf, weeklyPdf, metrics, portfolio, progressPdf, progressExcel };
