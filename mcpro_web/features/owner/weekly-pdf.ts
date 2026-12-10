import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { fmtDate, fmtNumber } from "@/lib/format";
import type { ProjectTimezone } from "@/lib/models";
import type { DelayRanking, PortfolioSummary } from "./models";

const colors = {
  navy: rgb(0.035, 0.082, 0.14),
  slate: rgb(0.25, 0.34, 0.43),
  light: rgb(0.93, 0.95, 0.97),
  white: rgb(1, 1, 1),
};
const columns = [38, 245, 327, 414, 506];

function printable(value: string, font: PDFFont, size: number, maxWidth: number) {
  const safe = value.normalize("NFKD").replace(/[^\x20-\x7E]/g, " ");
  if (font.widthOfTextAtSize(safe, size) <= maxWidth) return safe;
  let end = safe.length;
  while (font.widthOfTextAtSize(`${safe.slice(0, end)}...`, size) > maxWidth) end--;
  return `${safe.slice(0, end)}...`;
}

export async function weeklyReportPdf(summary: PortfolioSummary, ranking: DelayRanking, timezone: ProjectTimezone) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Ringkasan Mingguan - Midland Build Tracker");
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const generated = new Date().toISOString();
  const reportDate = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: timezone }).format(new Date(generated));

  function createPage(heading: string) {
    const page = pdf.addPage([595, 842]);
    page.drawRectangle({ x: 0, y: 732, width: 595, height: 110, color: colors.navy });
    page.drawText("MIDLAND PROPERTI", { x: 36, y: 802, font: bold, size: 10, color: rgb(0.83, 0.66, 0.33) });
    page.drawText(heading, { x: 36, y: 770, font: bold, size: 26, color: colors.white });
    page.drawText(`Dibuat ${fmtDate(generated, timezone, true)}`, { x: 37, y: 746, font: normal, size: 10, color: colors.white });
    page.drawText(`Midland Build Tracker     |     ${pdf.getPageCount()}`, { x: 38, y: 32, font: normal, size: 9, color: colors.slate });
    return page;
  }

  const cards = [
    ["Proyek", fmtNumber(summary.projectCount)],
    ["Unit", fmtNumber(summary.totalUnits)],
    ["Rata-rata progres", `${fmtNumber(summary.averageProgress, 1)}%`],
    ["Unit selesai", fmtNumber(summary.completedUnits)],
    ["Unit terlambat", fmtNumber(summary.delayedUnits)],
  ];
  const projectRows = summary.projects.map((project) => [
    project.projectName, fmtNumber(project.totalUnits), `${fmtNumber(project.averageProgress, 1)}%`,
    fmtNumber(project.completedUnits), fmtNumber(project.delayedUnits),
  ]);
  let lastSummaryPage: PDFPage | undefined;
  let remainingHeadingY = 0;

  for (let start = 0; start < Math.max(projectRows.length, 1); start += 22) {
    const page = createPage("Ringkasan Mingguan");
    for (const [index, [label, value]] of cards.entries()) {
      const x = 36 + index * 106;
      page.drawRectangle({ x, y: 646, width: 98, height: 55, color: colors.light });
      page.drawText(label, { x: x + 8, y: 681, font: normal, size: 8, color: colors.slate });
      page.drawText(value, { x: x + 8, y: 658, font: bold, size: 17, color: colors.navy });
    }
    page.drawText("Rekap progres per proyek", { x: 38, y: 616, font: bold, size: 14, color: colors.navy });
    page.drawRectangle({ x: 34, y: 575, width: 526, height: 25, color: colors.navy });
    ["Proyek", "Unit", "Progres", "Selesai", "Terlambat"].forEach((heading, index) => page.drawText(heading, {
      x: columns[index], y: 584, font: bold, size: 10, color: colors.white,
    }));
    const pageRows = projectRows.slice(start, start + 22);
    pageRows.forEach((row, index) => {
      const y = 555 - index * 22;
      if (index % 2 === 0) page.drawRectangle({ x: 34, y: y - 6, width: 526, height: 22, color: colors.light });
      row.forEach((value, column) => page.drawText(printable(value, normal, 10, column === 0 ? 198 : 62), {
        x: columns[column], y, font: normal, size: 10, color: colors.navy,
      }));
    });
    if (!projectRows.length) page.drawText("Belum ada proyek dalam cakupan laporan.", { x: 38, y: 553, font: normal, size: 10, color: colors.slate });
    lastSummaryPage = page;
    remainingHeadingY = 555 - Math.max(1, pageRows.length) * 22 - 25;
  }

  if (ranking.units.length) {
    const useSummaryPage = lastSummaryPage && remainingHeadingY - ranking.units.length * 42 >= 60;
    const page = useSummaryPage ? lastSummaryPage! : createPage("Unit Prioritas");
    const headingY = useSummaryPage ? remainingHeadingY : 693;
    page.drawText("Keterlambatan tertinggi", { x: 38, y: headingY, font: bold, size: 14, color: colors.navy });
    ranking.units.forEach((unit, index) => {
      const y = headingY - 31 - index * 42;
      const title = printable(`${index + 1}. ${unit.code}  |  ${unit.projectName}`, bold, 11, 474);
      const detail = printable(
        `${unit.contractorName || "Belum ada kontraktor"}  |  ${fmtNumber(unit.delayDays)} hari  |  Aktual ${fmtNumber(unit.overallProgress, 1)}%  /  Rencana ${fmtNumber(unit.plannedProgress, 1)}%`,
        normal, 9, 475,
      );
      if (index % 2 === 0) page.drawRectangle({ x: 34, y: y - 22, width: 526, height: 42, color: colors.light });
      page.drawText(title, { x: 41, y, font: bold, size: 11, color: colors.navy });
      page.drawText(detail, { x: 41, y: y - 15, font: normal, size: 9, color: colors.slate });
    });
  }

  const buffer = new Uint8Array(await pdf.save()).buffer;
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="laporan-mingguan-${reportDate}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
