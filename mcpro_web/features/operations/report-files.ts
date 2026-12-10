import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { ExportFormat } from "./types";

export type ReportRow = {
  code: string;
  project: string;
  cluster: string;
  contractor: string;
  actual: number;
  planned: number;
  status: string;
  delayDays: number;
};

function binaryResponse(bytes: ArrayBuffer, filename: string, contentType: string) {
  return new Response(bytes, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function progressReport(format: ExportFormat, rows: ReportRow[]) {
  if (format === "excel") {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Progres Unit", { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.columns = [
      { header: "Unit", key: "code", width: 17 },
      { header: "Proyek", key: "project", width: 36 },
      { header: "Cluster / blok", key: "cluster", width: 26 },
      { header: "Kontraktor", key: "contractor", width: 26 },
      { header: "Aktual (%)", key: "actual", width: 14 },
      { header: "Rencana (%)", key: "planned", width: 16 },
      { header: "Status", key: "status", width: 16 },
      { header: "Terlambat (hari)", key: "delayDays", width: 18 },
    ];
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF081424" } };
    sheet.autoFilter = "A1:H1";
    sheet.addRows(rows);
    const workbookBytes = await workbook.xlsx.writeBuffer();
    return binaryResponse(new Uint8Array(workbookBytes).buffer, "laporan-progres.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  }

  const widths = [74, 174, 140, 132, 64, 66, 81, 56];
  const textWidth = (text: string) => text.normalize("NFKD").replace(/[^\x20-\x7E]/gu, " ");
  const pdf = await PDFDocument.create();
  pdf.setTitle("Laporan Progres Unit - Midland Build Tracker");
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const headers = ["Unit", "Proyek", "Cluster / blok", "Kontraktor", "Aktual", "Rencana", "Status", "Hari"];
  const rowsPerPage = 23;
  const pageCount = Math.max(1, Math.ceil(rows.length / rowsPerPage));

  for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
    const page = pdf.addPage([842, 595]);
    page.drawText("Laporan Progres Unit", { x: 26, y: 547, size: 24, font: bold, color: rgb(0.03, 0.08, 0.14) });
    page.drawText(`Midland Build Tracker  |  ${rows.length} unit`, { x: 26, y: 523, size: 11, font: normal });
    page.drawRectangle({ x: 23, y: 488, width: 796, height: 21, color: rgb(0.03, 0.08, 0.14) });

    const drawRow = (values: string[], y: number, isHeader = false) => {
      let x = 28;
      const font = isHeader ? bold : normal;
      values.forEach((value, index) => {
        let normalized = textWidth(value);
        if (font.widthOfTextAtSize(normalized, 9) > widths[index] - 8) {
          while (font.widthOfTextAtSize(`${normalized}...`, 9) > widths[index] - 8) normalized = normalized.slice(0, -1);
          normalized += "...";
        }
        page.drawText(normalized, { x, y, size: 9, font, color: isHeader ? rgb(1, 1, 1) : rgb(0.1, 0.17, 0.25) });
        x += widths[index];
      });
    };

    drawRow(headers, 495, true);
    const pageRows = rows.slice(pageIndex * rowsPerPage, (pageIndex + 1) * rowsPerPage);
    pageRows.forEach((row, index) => {
      const y = 475 - index * 19;
      if (index % 2 === 0) page.drawRectangle({ x: 23, y: y - 6, width: 796, height: 19, color: rgb(0.94, 0.96, 0.98) });
      drawRow([row.code, row.project, row.cluster, row.contractor, `${row.actual}%`, `${row.planned}%`, row.status, String(row.delayDays)], y);
    });
    if (rows.length === 0) page.drawText("Tidak ada unit dengan filter ini.", { x: 28, y: 465, size: 11, font: normal });
    page.drawText(`Halaman ${pageIndex + 1} / ${pageCount}`, { x: 735, y: 25, size: 9, font: normal });
  }

  return binaryResponse(new Uint8Array(await pdf.save()).buffer, "laporan-progres.pdf", "application/pdf");
}

export async function sampleDocument(title: string, filename: string) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  page.drawText(title.replace(/[^\x20-\x7E]/gu, " "), { x: 42, y: 764, size: 20, font });
  page.drawText("Dokumen contoh Midland Build Tracker", { x: 42, y: 731, size: 12, font });
  return binaryResponse(new Uint8Array(await pdf.save()).buffer, filename, "application/pdf");
}
