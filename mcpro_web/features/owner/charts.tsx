"use client";

import { useState } from "react";
import { CurvePoint, SalesMetric } from "./models";
import styles from "./owner.module.css";

const percentage = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
const weekFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });

export const formatPercent = (value: number) => `${percentage.format(value)}%`;

const plot = { left: 46, top: 18, width: 590, height: 193 };
const scaleY = (percent: number) => plot.top + plot.height * (1 - percent / 100);

function chartPath(points: CurvePoint[], key: "plannedProgress" | "actualProgress") {
  let drawLine = false;
  return points.map((point, index) => {
    const value = point[key];
    if (value === null) {
      drawLine = false;
      return "";
    }
    const command = drawLine ? "L" : "M";
    drawLine = true;
    return `${command}${scaleX(index, points.length)} ${scaleY(value)}`;
  }).join(" ");
}

function scaleX(index: number, count: number) {
  return plot.left + plot.width * index / Math.max(1, count - 1);
}

export function ScheduleChart({ points, projectName }: { points: CurvePoint[]; projectName: string }) {
  const [selectedWeek, setSelectedWeek] = useState<string>();
  const active = points.find((point) => point.weekStart === selectedWeek) ??
    points.findLast((point) => point.actualProgress !== null) ?? points[0];

  if (!active) {
    return <div className={styles.empty}>Belum ada data baseline dan progres mingguan untuk proyek ini.</div>;
  }

  const activeIndex = points.indexOf(active);
  const activeX = scaleX(activeIndex, points.length);
  const tickIndexes = [...new Set(Array.from({ length: Math.min(6, points.length) }, (_, step) =>
    Math.round((points.length - 1) * step / Math.max(1, Math.min(6, points.length) - 1))))];

  return (
    <>
      <div className={styles.chartLegend}>
        <span><i className={styles.actualDot} /> Aktual</span>
        <span><i className={styles.plannedDot} /> Rencana</span>
      </div>
      <svg className={styles.curve} viewBox="0 0 656 240" role="img" aria-label={`Kurva progres mingguan ${projectName}`}>
        {[0, 25, 50, 75, 100].map((percent) => (
          <g key={percent}>
            <line x1={plot.left} x2={plot.left + plot.width} y1={scaleY(percent)} y2={scaleY(percent)} className={styles.gridLine} />
            <text x={plot.left - 9} y={scaleY(percent) + 4} textAnchor="end" className={styles.axisLabel}>{percent}%</text>
          </g>
        ))}
        {tickIndexes.map((index) => (
          <text key={index} x={scaleX(index, points.length)} y={235} textAnchor="middle" className={styles.axisLabel}>
            {weekFormat.format(new Date(points[index].weekStart))}
          </text>
        ))}
        <line x1={activeX} x2={activeX} y1={plot.top} y2={plot.top + plot.height} className={styles.selectionLine} />
        <path d={chartPath(points, "plannedProgress")} className={styles.plannedLine} />
        <path d={chartPath(points, "actualProgress")} className={styles.actualLine} />
        <circle cx={activeX} cy={scaleY(active.plannedProgress)} r={5} className={styles.plannedPoint} />
        {active.actualProgress !== null && <circle cx={activeX} cy={scaleY(active.actualProgress)} r={5} className={styles.actualPoint} />}
      </svg>
      <div className={styles.chartFooter}>
        <label>
          <span>Minggu mulai</span>
          <select value={active.weekStart} onChange={(event) => setSelectedWeek(event.target.value)}>
            {points.map((point) => (
              <option key={point.weekStart} value={point.weekStart}>{weekFormat.format(new Date(point.weekStart))}</option>
            ))}
          </select>
        </label>
        <div>
          <span>Rencana</span>
          <strong>{formatPercent(active.plannedProgress)}</strong>
        </div>
        <div>
          <span>Aktual</span>
          <strong>{active.actualProgress === null ? "Belum tersedia" : formatPercent(active.actualProgress)}</strong>
        </div>
      </div>
    </>
  );
}

const saleLabels = { cash: "Cash", kpr: "KPR", inhouse: "Inhouse" };

export function SalesChart({ rows }: { rows: SalesMetric[] }) {
  if (!rows.length) {
    return <div className={styles.empty}>Belum ada data penjualan untuk cakupan ini.</div>;
  }

  return (
    <div className={styles.salesRows}>
      {rows.map((row) => (
        <div key={row.paymentType} className={styles.salesRow}>
          <div>
            <strong>{saleLabels[row.paymentType]}</strong>
            <span>{percentage.format(row.soldUnits)} terjual · {percentage.format(row.completedUnits)} siap</span>
          </div>
          <div className={styles.progressWithLabel}>
            <progress value={row.averageProgress} max={100} aria-label={`Rata-rata progres ${saleLabels[row.paymentType]}`} />
            <strong>{formatPercent(row.averageProgress)}</strong>
          </div>
        </div>
      ))}
    </div>
  );
}
