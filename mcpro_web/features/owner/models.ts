export interface PortfolioMetrics {
  projectCount: number;
  totalUnits: number;
  averageProgress: number;
  completedUnits: number;
  delayedUnits: number;
}

export interface ProjectMetrics extends Omit<PortfolioMetrics, "projectCount"> {
  projectId: string;
  projectName: string;
  projectCode?: string;
  address?: string;
  timezone?: string;
}

export interface PortfolioSummary extends PortfolioMetrics {
  projects: ProjectMetrics[];
}

export interface DelayedUnit {
  id: string;
  code: string;
  projectId: string;
  projectName: string;
  clusterName?: string;
  blockName?: string;
  contractorName?: string;
  overallProgress: number;
  plannedProgress: number;
  delayDays: number;
}

export interface DelayedContractor {
  name: string;
  delayedUnits: number;
  maxDelayDays: number;
  averageDeviation: number;
}

export interface DelayRanking {
  units: DelayedUnit[];
  contractors: DelayedContractor[];
}

export interface CurvePoint {
  weekStart: string;
  plannedProgress: number;
  actualProgress: number | null;
}

export interface MapSite {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  totalUnits: number;
  delayedUnits: number;
}

export interface MapUnit {
  id: string;
  code: string;
  projectId: string;
  latitude: number;
  longitude: number;
  overallProgress: number;
  scheduleStatus: string;
}

export interface PortfolioMapData {
  projects: MapSite[];
  units: MapUnit[];
}

export type SaleCategory = "cash" | "kpr" | "inhouse";

export interface SalesMetric {
  paymentType: SaleCategory;
  soldUnits: number;
  averageProgress: number;
  completedUnits: number;
}

export interface WeeklySchedule {
  enabled: boolean;
  dayOfWeek: number;
  time: string;
  timezone: ProjectTimezone;
  channels: Array<"email" | "whatsapp">;
}

export const defaultWeeklySchedule: WeeklySchedule = {
  enabled: false,
  dayOfWeek: 1,
  time: "08:00",
  timezone: "Asia/Jakarta",
  channels: ["email"],
};
import type { ProjectTimezone } from "@/lib/models";

