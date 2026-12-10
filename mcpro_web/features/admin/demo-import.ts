import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import type { DemoContext } from "@/lib/demo/store";
import { ok } from "@/lib/demo/store";
import { importColumns, type ImportRow, type Template } from "./model";
import { newUnit, same, scopedProject, string, track, unitInput, ValidationError } from "./demo-validation";

export async function importUnits(ctx: DemoContext, templates: Template[]) {
  const form = await ctx.form();
  const projectId = string(form.get("projectId"));
  if (!projectId) throw new ValidationError("Pilih proyek untuk impor.");
  scopedProject(ctx, projectId);
  const mode = string(form.get("mode"));
  if (mode !== "preview" && mode !== "commit") throw new ValidationError("Mode impor tidak valid.");
  const file = form.get("file");
  if (!(file instanceof File) || !file.size || file.size > 5_000_000) {
    throw new ValidationError("Pilih berkas Excel/CSV dengan ukuran maksimal 5 MB.");
  }

  const extension = file.name.split(".").at(-1)?.toLowerCase();
  if (extension !== "csv" && extension !== "xlsx") throw new ValidationError("Format berkas wajib Excel (.xlsx) atau CSV (.csv).");
  const { Workbook } = await import("exceljs");
  const workbook = new Workbook();
  try {
    const buffer = await file.arrayBuffer();
    if (extension === "xlsx") await workbook.xlsx.load(buffer);
    else await workbook.csv.read(Readable.from([Buffer.from(buffer)]), { map: (value) => value });
  } catch {
    throw new ValidationError("Berkas tidak dapat dibaca. Periksa format atau gunakan template CSV.");
  }

  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.actualRowCount < 2) throw new ValidationError("Berkas belum berisi data unit.");
  if (sheet.rowCount > 1001 || sheet.columnCount > 50) throw new ValidationError("Impor dibatasi 1.000 baris per berkas.");
  const headings = new Map<string, number>();
  sheet.getRow(1).eachCell((cell, column) => {
    headings.set(cell.text.trim().replace(/^\uFEFF/, "").toLowerCase(), column);
  });
  const missing = importColumns.slice(0, 4).filter((column) => !headings.has(column.toLowerCase()));
  if (missing.length) throw new ValidationError(`Kolom wajib tidak ditemukan: ${missing.join(", ")}.`);

  const rows: ImportRow[] = [];
  const inputs: ReturnType<typeof unitInput>[] = [];
  const codes = new Set<string>();
  sheet.eachRow((sheetRow, position) => {
    if (position === 1) return;
    const read = (column: string) => {
      const index = headings.get(column.toLowerCase());
      const cell = index ? sheetRow.getCell(index) : undefined;
      if (cell?.value instanceof Date) return cell.value.toISOString().slice(0, 10);
      return cell?.text.trim() ?? "";
    };
    const row: ImportRow = {
      row: position, code: read("code"), clusterName: read("clusterName"), blockName: read("blockName"),
      unitType: read("unitType"), estimatedHandover: read("estimatedHandover"), errors: [],
    };
    if (!importColumns.some((key) => read(key))) return;
    rows.push(row);
    const cluster = ctx.store.clusters.find((entry) => entry.projectId === projectId && same(entry.clusterName, row.clusterName) && same(entry.blockName, row.blockName));
    const type = ctx.store.unitTypes.find((entry) => entry.projectId === projectId && same(entry.name, row.unitType));
    if (!cluster) row.errors.push("Cluster dan blok tidak terdaftar.");
    if (!type) row.errors.push("Tipe unit tidak terdaftar.");
    if (!row.code) row.errors.push("Kode unit wajib diisi.");
    const normalizedCode = row.code.toLocaleLowerCase("id");
    if (normalizedCode && codes.has(normalizedCode)) row.errors.push("Kode unit berulang di berkas.");
    if (normalizedCode) codes.add(normalizedCode);
    if (row.errors.length || !cluster || !type) return;
    try {
      inputs.push(unitInput(ctx, {
        code: row.code, projectId, clusterId: cluster.id, unitTypeId: type.id, estimatedHandover: row.estimatedHandover,
        latitude: read("latitude"), longitude: read("longitude"),
      }));
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      row.errors.push(error.message);
    }
  });

  if (!rows.length) throw new ValidationError("Berkas belum berisi data unit.");
  const preview = { rows, validCount: inputs.length };
  if (mode === "preview") return ok(preview, "Pratinjau impor siap diperiksa.");
  if (inputs.length !== rows.length) throw new ValidationError("Periksa kembali pratinjau. Ada baris yang tidak dapat diimpor.", 409);
  const entries = inputs.map((input) => newUnit(
    randomUUID(), input, templates.find((template) => template.unitTypeId === input.unitTypeId),
  ));
  ctx.store.units.push(...entries);
  for (const unit of entries) track(ctx, "Mengimpor unit", "unit", unit.id, projectId, undefined, unit);
  return ok({ ...preview, imported: entries.length }, `${entries.length} unit berhasil diimpor.`, 201);
}
