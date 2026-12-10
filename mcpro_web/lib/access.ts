import type { Profile, Role } from "./models";

export const webRoles: Role[] = ["admin", "pm", "marketing", "finance", "owner"];
export const roleNames: Record<Role, string> = {
  admin: "Administrator", pm: "Project Manager", marketing: "Marketing", finance: "Finance",
  owner: "Owner", field_supervisor: "Pengawas Lapangan", buyer: "Buyer",
};

export const permission = {
  overview: webRoles,
  projects: webRoles,
  units: webRoles,
  approvals: ["pm"],
  delays: ["admin", "pm", "owner"],
  announcements: ["admin", "pm", "marketing"],
  reports: ["admin", "pm", "owner", "finance"],
  tickets: ["admin", "pm"],
  visits: ["admin", "pm", "marketing"],
  finance: ["admin", "finance"],
  documents: ["admin", "pm", "finance"],
  profile: webRoles,
  master: ["admin"],
} satisfies Record<string, Role[]>;

export const canAccess = (user: Profile, section: keyof typeof permission) =>
  user.active !== false && (permission[section] as Role[]).includes(user.role);

export function inProjectScope(user: Profile, projectId: string) {
  return user.projectIds.includes("*") || user.projectIds.includes(projectId);
}
