export type Role = "admin" | "pm" | "marketing" | "finance" | "owner" | "field_supervisor" | "buyer";
export type ProjectTimezone = "Asia/Jakarta" | "Asia/Makassar" | "Asia/Jayapura";
export type ToastType = "success" | "warning" | "error" | "info";
export interface PaginationMeta { page: number; limit: number; total: number; totalPages: number }
export interface Envelope<T> {
  success: boolean;
  message: string;
  toastType: ToastType;
  data: T;
  timestamp?: string;
  pagination?: PaginationMeta;
}
export interface Profile {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  projectIds: string[];
  active?: boolean;
  roleLabel?: string;
}
export interface Coordinate { latitude: number; longitude: number; addressLabel?: string }
export interface Project {
  id: string;
  code: string;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  timezone: ProjectTimezone;
  totalUnits?: number;
  imageUrl?: string;
}
export interface Cluster {
  id: string;
  projectId: string;
  clusterName: string;
  blockName: string;
  siteplanSvgRef?: string;
}
export interface UnitType {
  id: string;
  projectId: string;
  name: string;
  landAreaM2: number;
  buildingAreaM2: number;
  specs?: string;
}
export interface SubItem { id: string; title: string; completed: boolean; updatedAt?: string }
export type ApprovalStatus = "approved" | "pending_pm" | "revision";
export type ScheduleStatus = "not_started" | "on_track" | "delayed" | "completed";
export interface Milestone {
  id: string;
  order: number;
  name: string;
  weightPercent: number;
  progressPercent: number;
  status: "pending" | "in_progress" | "completed";
  approvalStatus: ApprovalStatus;
  plannedStart: string;
  plannedEnd: string;
  actualEnd?: string;
  notes?: string;
  pmComment?: string;
  subItems: SubItem[];
}
export interface Unit {
  id: string;
  projectId: string;
  clusterId: string;
  unitTypeId: string;
  code: string;
  projectName?: string;
  clusterName?: string;
  blockName?: string;
  unitType?: string;
  landAreaM2?: number;
  buildingAreaM2?: number;
  supervisorId?: string;
  supervisorName?: string;
  contractorName?: string;
  buyerIds?: string[];
  buyerName?: string;
  timezone?: ProjectTimezone;
  overallProgress: number;
  plannedProgress: number;
  scheduleStatus: ScheduleStatus;
  delayDays: number;
  currentStageName?: string;
  estimatedHandover?: string;
  lastUpdatedAt?: string;
  coordinate?: Coordinate;
  latitude?: number | null;
  longitude?: number | null;
  heroImageUrl?: string;
  milestones: Milestone[];
  saleType?: "cash" | "kpr" | "inhouse" | "available";
}
export interface Media {
  id: string;
  unitId: string;
  unitCode?: string;
  milestoneId?: string;
  milestoneName?: string;
  progressUpdateId?: string;
  mediaType: "photo" | "video";
  imageUrl: string;
  caption: string;
  takenAt: string;
  takenTimeWib?: string;
  takenBy?: string;
  coordinate?: Coordinate;
  approvalStatus: ApprovalStatus;
}
export interface Approval {
  id: string;
  unitId: string;
  projectId: string;
  unitCode: string;
  milestoneId: string;
  milestoneName: string;
  submittedBy: string;
  progressPercent: number;
  previousProgress: number;
  updateDate: string;
  notes: string;
  approvalStatus: ApprovalStatus;
  comment?: string;
  subItemIdsCompleted?: string[];
}
export interface Notification {
  id: string;
  title: string;
  body: string;
  category: string;
  createdAt: string;
  read: boolean;
  projectId?: string;
  unitId?: string;
  userId?: string;
  severity?: "warning" | "critical" | "info";
}
export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  entityName: string;
  entityId: string;
  projectId?: string;
  before?: unknown;
  after?: unknown;
  createdAt: string;
}
