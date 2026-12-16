import { redirect } from "next/navigation";
import { Login } from "@/features/auth/login";
import { currentProfile, demoMode, isWebUser, passwordEnabled } from "@/lib/server-api";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const [user, query] = await Promise.all([currentProfile(), searchParams]);
  if (isWebUser(user)) redirect("/overview");
  const demo = demoMode();
  const initialEmail = typeof query.email === "string" ? query.email.trim() : "";
  return <Login demo={demo} password={!demo && passwordEnabled()} expired={query.expired === "1"} initialEmail={initialEmail} />;
}
