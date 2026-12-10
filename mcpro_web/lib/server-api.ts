import { cache } from "react";
import { cookies } from "next/headers";
import { webRoles } from "./access";
import { getDemoStore } from "./demo/store";
import type { Envelope, Profile } from "./models";

export const sessionCookie = "midland_session";
export const sessionSeconds = 60 * 60 * 8;
export const demoMode = () => process.env.MCPRO_DEMO === "true" ||
  (process.env.NODE_ENV === "development" && process.env.MCPRO_DEMO !== "false" && !process.env.MCPRO_API_BASE_URL);
export const passwordEnabled = () => process.env.MCPRO_PASSWORD_LOGIN === "true";

export function readDemoUser(token: string) {
  const store = getDemoStore();
  const session = store.sessions.get(token);
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    store.sessions.delete(token);
    return null;
  }
  return store.users.find((user) => user.id === session.userId && user.active !== false) ?? null;
}

export function isWebUser(user: Profile | null | undefined): user is Profile {
  return Boolean(user && user.active !== false && webRoles.includes(user.role));
}

export function upstreamUrl(path: string[], query = "") {
  const root = process.env.MCPRO_API_BASE_URL;
  if (!root) throw new Error("MCPRO_API_BASE_URL is not configured.");
  const url = new URL(root.replace(/\/$/, ""));
  if (!["http:", "https:"].includes(url.protocol) || url.search || url.hash || url.username || url.password) {
    throw new Error("MCPRO_API_BASE_URL is invalid.");
  }
  url.pathname = `${url.pathname.replace(/\/$/, "")}/${path.map(encodeURIComponent).join("/")}`;
  url.search = query;
  return url;
}

export function browserProfile(user: Profile): Profile {
  return {
    id: user.id, name: user.name, email: user.email, phone: user.phone,
    role: user.role, roleLabel: user.roleLabel, projectIds: user.projectIds ?? [],
    active: user.active,
  };
}

export const currentProfile = cache(async () => {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return null;
  if (demoMode()) {
    const profile = readDemoUser(token);
    return profile ? browserProfile(profile) : null;
  }
  const response = await fetch(upstreamUrl(["users", "me"]), {
    cache: "no-store", redirect: "error", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error("Layanan profil sedang tidak tersedia.");
  const result: Envelope<Profile> = await response.json();
  return result.success ? browserProfile(result.data) : null;
});

