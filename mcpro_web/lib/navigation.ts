import {
  Building2, CalendarClock, ChartNoAxesCombined, ClipboardCheck, Clock3,
  Database, FileChartColumn, FileText, House, Layers3, LayoutDashboard, ListChecks, MapPinned,
  Megaphone, Network, ShieldCheck, Tickets, UsersRound, WalletCards,
} from "lucide-react";

export const workspaceLinks = [
  { href: "/overview", label: "Ringkasan", icon: LayoutDashboard, section: "overview" },
  { href: "/projects", label: "Proyek", icon: Building2, section: "projects" },
  { href: "/units", label: "Unit & progres", icon: House, section: "units" },
  { href: "/approvals", label: "Verifikasi progres", icon: ClipboardCheck, section: "approvals" },
  { href: "/delays", label: "Unit terlambat", icon: Clock3, section: "delays" },
  { href: "/announcements", label: "Pengumuman", icon: Megaphone, section: "announcements" },
  { href: "/reports", label: "Laporan & ekspor", icon: FileChartColumn, section: "reports" },
] as const;

export const serviceLinks = [
  { href: "/tickets", label: "Permintaan Bantuan", icon: Tickets, section: "tickets" },
  { href: "/visits", label: "Kunjungan lokasi", icon: CalendarClock, section: "visits" },
  { href: "/finance", label: "Termin", icon: WalletCards, section: "finance" },
  { href: "/documents", label: "Dokumen", icon: FileText, section: "documents" },
] as const;

export const masterLinks = [
  { href: "/master/projects", label: "Data proyek", icon: Building2, section: "master" },
  { href: "/master/clusters", label: "Cluster & blok", icon: Layers3, section: "master" },
  { href: "/master/unit-types", label: "Tipe unit", icon: Database, section: "master" },
  { href: "/master/units", label: "Data unit", icon: House, section: "master" },
  { href: "/master/templates", label: "Template Progress", icon: ListChecks, section: "master" },
  { href: "/master/assignments", label: "Penugasan & buyer", icon: Network, section: "master" },
  { href: "/master/baseline", label: "Jadwal baseline", icon: ChartNoAxesCombined, section: "master" },
  { href: "/master/site-plan", label: "Site plan", icon: MapPinned, section: "master" },
  { href: "/master/users", label: "Pengguna & akses", icon: UsersRound, section: "master" },
  { href: "/master/audit", label: "Log audit", icon: ShieldCheck, section: "master" },
] as const;

export const supplementalLabels: Record<string, string> = { "/profile": "Profil saya" };

