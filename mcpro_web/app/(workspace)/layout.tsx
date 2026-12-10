import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { currentProfile, demoMode, isWebUser } from "@/lib/server-api";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const user = await currentProfile();
  if (!isWebUser(user)) redirect("/login");
  return <Shell user={user} demo={demoMode()}>{children}</Shell>;
}
