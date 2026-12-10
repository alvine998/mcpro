"use client";

import { useState } from "react";
import { Field } from "@/components/ui";
import { useDebounce, useList } from "@/lib/apiClient";
import type { Cluster, Project, Unit } from "@/lib/models";

export function useAdminUnits(limit = 15) {
  const [projectId, setProject] = useState("");
  const [clusterId, setCluster] = useState("");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const search = useDebounce(query.trim());
  const projects = useList<Project>("/projects", { limit: 100 });
  const clusters = useList<Cluster>(projectId ? "/clusters" : null, { projectId, limit: 100 });
  const units = useList<Unit>("/units", { projectId, clusterId, search, page, limit, sortBy: "code", sortOrder: "asc" });
  return {
    projects, clusters, units, page, setPage, projectId, clusterId, query,
    setProjectId: (value: string) => { setProject(value); setCluster(""); setPage(1); },
    setClusterId: (value: string) => { setCluster(value); setPage(1); },
    setQuery: (value: string) => { setQuery(value); setPage(1); },
  };
}

export function UnitListFilter({ filter }: { filter: ReturnType<typeof useAdminUnits> }) {
  const { projects, clusters, query, projectId, clusterId, setProjectId, setClusterId, setQuery } = filter;
  return (
    <div className="filter-bar">
      <div className="admin-filter-search"><Field label="Cari kode unit"><input type="search" placeholder="Contoh A-01" value={query} onChange={(event) => setQuery(event.target.value)} /></Field></div>
      <Field label="Proyek">
        <select value={projectId} onChange={(event) => setProjectId(event.target.value)} disabled={projects.loading}>
          <option value="">Semua proyek</option>
          {projects.data.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>
      </Field>
      <Field label="Cluster / blok">
        <select value={clusterId} onChange={(event) => setClusterId(event.target.value)} disabled={!projectId || clusters.loading}>
          <option value="">{projectId ? "Semua cluster dan blok" : "Pilih proyek dahulu"}</option>
          {clusters.data.map((cluster) => <option key={cluster.id} value={cluster.id}>{cluster.clusterName} / {cluster.blockName}</option>)}
        </select>
      </Field>
      {(projects.error || clusters.error) && <p className="admin-form-error" role="alert">{projects.error || clusters.error}</p>}
    </div>
  );
}
