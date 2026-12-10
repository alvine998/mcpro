export const defaultMilestones = [
  { name: "Persiapan & Pematangan Lahan", weightPercent: 5, checklist: ["Pembersihan dan pengukuran lahan"] },
  { name: "Pondasi & Sloof", weightPercent: 15, checklist: ["Pengecoran fondasi dan sloof"] },
  { name: "Struktur Utama", weightPercent: 20, checklist: ["Pengecoran kolom, balok dan pelat"] },
  { name: "Dinding & Atap", weightPercent: 20, checklist: ["Pemasangan pasangan dinding dan penutup atap"] },
  { name: "Instalasi MEP", weightPercent: 15, checklist: ["Instalasi listrik dan pipa"] },
  { name: "Finishing Interior & Eksterior", weightPercent: 20, checklist: ["Pemasangan lantai dan pengecatan"] },
  { name: "Pemeriksaan & Serah Terima", weightPercent: 5, checklist: ["Pemeriksaan akhir sebelum serah terima"] },
];

export const roles = [
  ["admin", "Admin"], ["pm", "Project Manager"], ["marketing", "Marketing"], ["finance", "Finance"],
  ["owner", "Owner"], ["field_supervisor", "Pengawas Lapangan"], ["buyer", "Buyer"],
] as const;

export interface Template {
  id: string;
  projectId: string;
  unitTypeId: string;
  name: string;
  items: TemplateItem[];
}

export interface TemplateItem {
  name: string;
  weightPercent: number;
  checklist: string[];
}

export interface ImportPreview {
  rows: ImportRow[];
  validCount: number;
  imported?: number;
}

export interface ImportRow {
  row: number;
  code: string;
  clusterName: string;
  blockName: string;
  unitType: string;
  estimatedHandover: string;
  errors: string[];
}

export interface UnitAssignment {
  supervisorId?: string;
  contractorName: string;
  buyerIds: string[];
}

export const importColumns = ["code", "clusterName", "blockName", "unitType", "estimatedHandover", "latitude", "longitude"] as const;
