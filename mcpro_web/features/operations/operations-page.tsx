"use client";

import type { Profile } from "@/lib/models";
import { ApprovalsPage } from "./approvals";
import { ProjectsPage, UnitDetailPage, UnitsPage } from "./projects";
import { AnnouncementsPage, DocumentsPage, FinancePage, TicketsPage, VisitsPage } from "./workflows";
import "./operations.css";

export default function OperationsPage({ section, id, profile, live }: { section: string; id?: string; profile?: Profile; live: boolean }) {
  return <div className="operations"><OperationsSection section={section} id={id} profile={profile} live={live} /></div>;
}

function OperationsSection({ section, id, profile, live }: { section: string; id?: string; profile?: Profile; live: boolean }) {
  switch (section) {
    case "projects": return <ProjectsPage />;
    case "units": return id ? <UnitDetailPage key={id} id={id} profile={profile} /> : <UnitsPage />;
    case "approvals": return <ApprovalsPage />;
    case "delays": return <UnitsPage delays />;
    case "announcements": return <AnnouncementsPage />;
    case "reports": return <UnitsPage report />;
    case "tickets": return <TicketsPage />;
    case "visits": return <VisitsPage />;
    case "finance": return <FinancePage live={live} />;
    case "documents": return <DocumentsPage profile={profile} />;
    default: return null;
  }
}
