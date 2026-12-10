const { Readable } = require("node:stream");
const ExcelJS = require("exceljs");
const { db, models: m } = require("../models");
const { ApiError, date, ensure, send } = require("../services/http");
const { validateWorkbook } = require("../services/spreadsheets");
const { createUnitRecord, findProjectOrThrow } = require("../services/units");
const { audit } = require("../services/access");

async function importUnits(req, res) {
  ensure(req.file, 422, "Pilih berkas Excel atau CSV.");
  const { projectId, mode } = req.input;
  const book = new ExcelJS.Workbook();
  const fileName = req.file.originalname.toLowerCase();
  let sheet;
  try {
    if (fileName.endsWith(".xlsx")) {
      await validateWorkbook(req.file.buffer);
      await book.xlsx.load(req.file.buffer);
      sheet = book.worksheets[0];
    } else if (fileName.endsWith(".csv")) {
      sheet = await book.csv.read(Readable.from([req.file.buffer]), {
        map: (value) => value,
      });
    }
  } catch {
    throw new ApiError(422, "Berkas impor tidak dapat dibaca.");
  }
  ensure(
    sheet &&
      sheet.rowCount > 1 &&
      sheet.rowCount <= 1001 &&
      sheet.columnCount <= 50,
    422,
    "Gunakan berkas dengan 1 sampai 1.000 baris data dan maksimal 50 kolom.",
  );
  const headers = [];
  sheet.getRow(1).eachCell((cell, column) => {
    headers[column] = cell.text
      .replace(/^\uFEFF/, "")
      .trim()
      .toLowerCase();
  });
  for (const [oldName, expected] of [
    ["cluster", "clustername"],
    ["block", "blockname"],
  ]) {
    if (!headers.includes(expected) && headers.includes(oldName))
      headers[headers.indexOf(oldName)] = expected;
  }
  ensure(
    ["code", "clustername", "blockname", "unittype"].every((header) =>
      headers.includes(header),
    ),
    422,
    "Header wajib: code, clusterName, blockName, unitType.",
  );
  const result = await db.transaction(async (transaction) => {
    await findProjectOrThrow(projectId, transaction, mode === "commit");
    const [clusters, types, existing] = await Promise.all([
      m.cluster_blocks.findAll({
        where: { project_id: projectId },
        transaction,
      }),
      m.unit_types.findAll({ where: { project_id: projectId }, transaction }),
      m.units.findAll({
        where: { project_id: projectId },
        attributes: ["code"],
        transaction,
      }),
    ]);
    const normalize = (value) =>
      value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
    const seen = new Set(existing.map((row) => normalize(row.code)));
    const rows = [];
    const valid = [];
    sheet.eachRow((record, row) => {
      if (row === 1) return;
      const value = (key) =>
        record
          .getCell(
            headers.indexOf(key) > 0
              ? headers.indexOf(key)
              : sheet.columnCount + 1,
          )
          .text.trim();
      const code = value("code");
      const cluster = clusters.find(
        (item) =>
          normalize(item.cluster_name) === normalize(value("clustername")) &&
          normalize(item.block_name) === normalize(value("blockname")),
      );
      const type = types.find(
        (item) => normalize(item.name) === normalize(value("unittype")),
      );
      const dateColumn = headers.indexOf("estimatedhandover");
      const dueCell = dateColumn > 0 ? record.getCell(dateColumn) : null;
      const due =
        dueCell?.value instanceof Date
          ? dueCell.value.toISOString().slice(0, 10)
          : value("estimatedhandover");
      const errors = [];
      if (!code || code.length > 60)
        errors.push("Kode unit wajib diisi, maksimal 60 karakter.");
      else if (seen.has(normalize(code)))
        errors.push("Kode unit sudah digunakan atau duplikat.");
      if (code) seen.add(normalize(code));
      if (!cluster) errors.push("Cluster atau blok tidak ditemukan.");
      if (!type) errors.push("Tipe unit tidak ditemukan.");
      if (due && !date.safeParse(due).success)
        errors.push("Tanggal estimasi harus YYYY-MM-DD.");
      const latitude =
        value("latitude") === "" ? null : Number(value("latitude"));
      const longitude =
        value("longitude") === "" ? null : Number(value("longitude"));
      if (
        (latitude === null) !== (longitude === null) ||
        (latitude !== null &&
          (!Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            Math.abs(latitude) > 90 ||
            Math.abs(longitude) > 180))
      )
        errors.push("Koordinat tidak valid.");
      rows.push({
        row,
        code,
        clusterName: value("clustername"),
        blockName: value("blockname"),
        unitType: value("unittype"),
        estimatedHandover: due,
        errors,
      });
      if (!errors.length)
        valid.push({
          code,
          projectId,
          clusterId: cluster.id,
          unitTypeId: type.id,
          estimatedHandover: due || null,
          latitude,
          longitude,
        });
    });
    ensure(rows.length, 422, "Berkas impor tidak memiliki data.");
    const report = {
      rows,
      validCount: valid.length,
      errorCount: rows.length - valid.length,
      imported: 0,
    };
    if (mode === "commit" && valid.length === rows.length) {
      for (const item of valid) await createUnitRecord(req, item, transaction);
      report.imported = valid.length;
    }
    await audit(req, "import_units", "unit_import", { id: projectId }, transaction, null, {
      mode,
      rows: rows.length,
      validCount: valid.length,
      errorCount: rows.length - valid.length,
      imported: report.imported,
    });
    return report;
  });
  return send(res, result, {
    toastType: result.errorCount ? "warning" : "success",
  });
}

module.exports = { importUnits };
