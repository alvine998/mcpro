import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import AdminPage from "@/features/admin/admin-page";
import OperationsPage from "@/features/operations/operations-page";
import { OwnerDashboard, InternalOverview } from "@/features/owner/dashboard";
import { ProfilePage } from "@/features/auth/profile";
import { Panel } from "@/components/ui";
import { canAccess, permission } from "@/lib/access";
import { masterLinks } from "@/lib/navigation";
import { currentProfile, demoMode, isWebUser } from "@/lib/server-api";

export default async function WorkspacePage({ params }: PageProps<"/[[...segments]]">) {
  const [{ segments = [] }, profile] = await Promise.all([params, currentProfile()]);
  if (!isWebUser(profile)) redirect("/login");
  const [entry = "overview", id] = segments;
  if (!Object.hasOwn(permission, entry) || segments.length > 2 ||
    (entry === "master" && !masterLinks.some((link) => link.href === `/master/${id}`)) ||
    (entry !== "master" && entry !== "units" && id)) notFound();
  const section = entry as keyof typeof permission;
  if (!canAccess(profile, section)) return <Panel className="forbidden-panel">
    <LockKeyhole size={24} />
    <h1>Akses dibatasi</h1>
    <p>Peran Anda tidak memiliki izin untuk membuka halaman ini.</p>
    <Link href="/" className="button button-primary">Kembali ke ringkasan</Link>
  </Panel>;
  if (section === "overview") return profile.role === "owner" ? <OwnerDashboard user={profile} /> : <InternalOverview user={profile} />;
  if (section === "profile") return <ProfilePage user={profile} />;
  if (section === "master" && id) return <AdminPage section={id} adminId={profile.id} />;
  return <OperationsPage section={section} id={id} profile={profile} live={!demoMode()} />;
}
