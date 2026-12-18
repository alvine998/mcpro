export type UserRole = 'buyer' | 'field_supervisor';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  roleLabel: string;
  projectScope: string;
  avatarInitials: string;
  biometricEnabled: boolean;
  whatsappNotifEnabled: boolean;
  pushNotifEnabled: boolean;
  consentAt?: string | null;
  consentVersion?: string | null;
}

export type MilestoneStatus = 'pending' | 'in_progress' | 'completed';
export type ApprovalStatus = 'approved' | 'pending_pm' | 'revision';

export interface MilestoneSubItem {
  id: string;
  title: string;
  completed: boolean;
  updatedAt?: string;
}

export interface MilestoneStage {
  id: string;
  order: number;
  name: string;
  weightPercent: number;
  progressPercent: number;
  proposedProgress?: number;
  status: MilestoneStatus;
  approvalStatus: ApprovalStatus;
  plannedStart: string;
  plannedEnd: string;
  actualEnd?: string;
  notes: string;
  pmComment?: string;
  subItems: MilestoneSubItem[];
}

export interface GeoCoordinate {
  latitude: number | null;
  longitude: number | null;
  addressLabel: string;
}

export interface ProgressMedia {
  id: string;
  unitId: string;
  unitCode: string;
  milestoneId: string;
  milestoneName: string;
  progressUpdateId?: string | null;
  mediaType: 'photo' | 'video';
  imageUrl: string;
  caption: string;
  takenAt: string;
  takenTimeWib: string;
  takenBy: string;
  coordinate: GeoCoordinate;
  approvalStatus: ApprovalStatus;
}

export interface UnitDocument {
  id: string;
  unitId: string | null;
  category: 'SPR' | 'PPJB' | 'Denah' | 'PBG' | 'Sertifikat' | 'BAST';
  title: string;
  fileSize: string;
  uploadedAt: string;
  fileUrl: string;
  verified: boolean;
}

export interface PaymentTermin {
  id: string;
  unitId: string;
  terminNumber: number;
  label: string;
  dueDate: string;
  amount: number;
  status: 'paid' | 'upcoming' | 'due_soon';
  linkedMilestone: string;
  invoiceUrl?: string | null;
  receiptUrl?: string | null;
}

export type TicketStatus = 'open' | 'in_progress' | 'resolved';
export type TicketPriority = 'low' | 'medium' | 'high';

export interface ComplaintTicket {
  id: string;
  ticketCode: string;
  unitId: string;
  unitCode: string;
  category: 'Kualitas Bangunan' | 'Jadwal Progres' | 'Dokumen' | 'Lainnya';
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  createdAt: string;
  targetDate: string;
  assignedTo: string;
  photoUrl?: string;
  lastReply?: string;
}

export interface SiteVisitRequest {
  id: string;
  unitId: string;
  unitCode: string;
  visitDate: string;
  timeSlot: '09:00 - 11:00 WIB' | '13:00 - 15:00 WIB' | '15:00 - 17:00 WIB';
  visitorCount: number;
  notes: string;
  status: 'requested' | 'confirmed' | 'cancelled';
}

export interface HandoverRecord {
  unitId: string;
  scheduledDate: string;
  signed: boolean;
  signedAt?: string;
  signerName?: string;
  bastNumber?: string;
  notes?: string;
}

export interface PropertyUnit {
  id: string;
  code: string;
  projectName: string;
  projectId?: string;
  clusterName: string;
  clusterId?: string;
  timezone?: string;
  blockName: string;
  unitType: string;
  landAreaM2: number;
  buildingAreaM2: number;
  buyerName: string;
  buyerPhone: string;
  marketingName: string;
  marketingWhatsapp: string;
  supervisorName: string;
  contractorName: string;
  overallProgress: number;
  plannedProgress: number;
  currentStageName: string;
  estimatedHandover: string;
  scheduleStatus: 'on_track' | 'delayed' | 'completed' | 'not_started';
  delayDays: number;
  lastUpdatedAt: string;
  coordinate: GeoCoordinate;
  heroImageUrl: string;
  milestones: MilestoneStage[];
  handover: HandoverRecord;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  category: 'progress' | 'announcement' | 'approval' | 'ticket' | 'handover';
  createdAt: string;
  read: boolean;
  unitId?: string;
}

export interface OfflineSyncItem {
  id: string;
  unitId: string;
  unitCode: string;
  actionType:
    | 'progress_update'
    | 'geotag_photo'
    | 'daily_report'
    | 'defect_log'
    | 'defect_status'
    | 'bulk_progress';
  defectId?: string;
  mediaId?: string;
  milestoneId?: string;
  error?: string;
  summary: string;
  createdAt: string;
  coordinate?: GeoCoordinate;
  status: 'queued' | 'syncing' | 'synced' | 'failed';
}

export interface DailyFieldReport {
  id: string;
  reportDate: string;
  projectName: string;
  clusterName: string;
  weather: 'Cerah' | 'Berawan' | 'Hujan Ringan' | 'Hujan Deras';
  workerCount: number;
  activeUnitsCount: number;
  obstacles: string;
  notes: string;
  submittedBy: string;
  synced: boolean;
}

export interface DefectItem {
  id: string;
  unitId: string;
  unitCode: string;
  area: string;
  description: string;
  severity: 'minor' | 'major' | 'critical';
  status: 'open' | 'fixing' | 'verified';
  reportedDate: string;
  targetFixDate: string;
  photoUrl: string;
  coordinate: GeoCoordinate;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  toastType: 'success' | 'warning' | 'error' | 'info';
  data: T;
  timestamp: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
