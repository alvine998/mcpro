export type Decision = "approved" | "revision";

export const ticketStatuses = {
  open: "Terbuka",
  in_progress: "Ditangani",
  resolved: "Selesai",
} as const;

export type TicketStatus = keyof typeof ticketStatuses;

export type Ticket = {
  id: string;
  ticketCode: string;
  unitId: string;
  unitCode: string;
  type: "complaint" | "defect";
  title: string;
  description: string;
  priority: "low" | "medium" | "high";
  status: TicketStatus;
  targetDate: string;
  assignedTo: string;
  lastReply?: string;
  photoUrl?: string;
};

export const visitStatuses = {
  requested: "Menunggu konfirmasi",
  confirmed: "Dikonfirmasi",
  cancelled: "Dibatalkan",
} as const;

export type SiteVisit = {
  id: string;
  unitId: string;
  unitCode: string;
  visitDate: string;
  timeSlot: string;
  visitorCount: number;
  buyerName?: string;
  notes: string;
  status: keyof typeof visitStatuses;
};

export type Payment = {
  id: string;
  unitId: string;
  unitCode: string;
  terminNumber?: number;
  label: string;
  party: "buyer" | "contractor";
  dueDate: string;
  amount: number;
  status: "paid" | "upcoming" | "due_soon";
  linkedMilestone: string;
  linkedMilestoneId?: string | null;
  invoiceUrl?: string | null;
  receiptUrl?: string | null;
  validatedProgress: number;
};

export const documentCategories = ["SPR", "PPJB", "Denah", "PBG", "Sertifikat", "BAST"] as const;
export type DocumentCategory = (typeof documentCategories)[number];

export type ProjectDocument = {
  id: string;
  projectId: string;
  unitId?: string;
  unitCode?: string;
  projectName: string;
  category: DocumentCategory;
  title: string;
  uploadedAt: string;
  fileUrl: string;
  verified: boolean;
  archived: boolean;
};

export type Announcement = {
  id: string;
  title: string;
  body: string;
  channels: string[];
  audience: "all" | "project" | "cluster" | "unit";
  projectId?: string;
  clusterId?: string;
  unitId?: string;
  createdAt: string;
};

export type ExportFormat = "pdf" | "excel";
