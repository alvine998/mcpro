"use client";

import type { Profile } from "@/lib/models";
import { ApprovalsPage } from "./approvals";
import { ProjectsPage, UnitDetailPage, UnitsPage } from "./projects";
import { AnnouncementsPage, DocumentsPage, FinancePage, TicketsPage, VisitsPage } from "./workflows";
import "./operations.css";

export default function OperationsPage({ section, id, profile }: { section: string; id?: string; profile?: Profile }) {
  return <div className="operations"><OperationsSection section={section} id={id} profile={profile} /></div>;
}

function OperationsSection({ section, id, profile }: { section: string; id?: string; profile?: Profile }) {
  switch (section) {
    case "projects": return <ProjectsPage />;
    case "units": return id ? <UnitDetailPage key={id} id={id} profile={profile} /> : <UnitsPage />;
    case "approvals": return <ApprovalsPage />;
    case "delays": return <UnitsPage delays />;
    case "announcements": return <AnnouncementsPage />;
    case "reports": return <UnitsPage report />;
    case "tickets": return <TicketsPage />;
    case "visits": return <VisitsPage />;
    case "finance": return <FinancePage />;
    case "documents": return <DocumentsPage profile={profile} />;
    default: return null;
  }
}
