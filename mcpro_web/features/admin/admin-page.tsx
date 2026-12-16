"use client";

import { AssignmentsPage } from "./assignments";
import { AuditPage } from "./audit-page";
import { BaselinePage } from "./baseline";
import { MasterPage } from "./master";
import { SitePlanPage } from "./site-plan";
import { TemplatesPage } from "./templates";
import "./admin.css";

export default function AdminPage({ section, adminId }: { section: string; adminId: string }) {
  switch (section) {
    case "projects":
    case "clusters":
    case "unit-types":
    case "units":
    case "users":
      return <MasterPage key={section} resource={section} />;
    case "templates": return <TemplatesPage />;
    case "assignments": return <AssignmentsPage />;
    case "baseline": return <BaselinePage />;
    case "site-plan": return <SitePlanPage adminId={adminId} />;
    case "audit": return <AuditPage />;
    default: return null;
  }
}
