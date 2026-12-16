"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import {
  ListState,
  PageHeading,
  Pagination,
  Panel,
  ProgressBar,
  StatusBadge,
} from "@/components/ui";
import { useList } from "@/lib/apiClient";
import { fmtDate, fmtNumber } from "@/lib/format";
import type { Media, Unit } from "@/lib/models";
import { AdminDialog } from "./admin-dialog";
import { SitePlots } from "./site-plots";
import { SiteMap } from "./site-map";
import { UnitListFilter, useAdminUnits } from "./unit-list-filter";

const scheduleLabels = {
  not_started: "Belum mulai",
  on_track: "Berjalan",
  delayed: "Terlambat",
  completed: "Selesai",
};

function PlotDetail({ unit, onClose }: { unit: Unit; onClose: () => void }) {
  const media = useList<Media>("/media", {
    unitId: unit.id,
    sortBy: "takenAt",
    sortOrder: "desc",
    limit: 12,
  });
  const photo = media.data.find((entry) => entry.mediaType === "photo");
  const point = photo?.coordinate ?? unit.coordinate;
  return (
    <AdminDialog title={`Unit ${unit.code}`} drawer onClose={onClose}>
      <div className="stack">
        <div>
          <p className="muted">
            {unit.projectName} · {unit.clusterName} / {unit.blockName}
          </p>
          <StatusBadge status={unit.scheduleStatus} />
        </div>
        <div className="stack">
          <div>
            Progres aktual{" "}
            <strong>{fmtNumber(unit.overallProgress, 1)}%</strong>
          </div>
          <ProgressBar value={unit.overallProgress} />
          {unit.currentStageName && (
            <p className="muted">{unit.currentStageName}</p>
          )}
          {unit.estimatedHandover && (
            <p>
              Target serah terima{" "}
              {fmtDate(unit.estimatedHandover, unit.timezone)}
            </p>
          )}
        </div>
        <section className="stack">
          <h3>Foto progres terbaru</h3>
          <ListState
            loading={media.loading}
            error={media.error}
            empty={!photo}
            onRetry={media.reload}
          >
            {photo && (
              <figure className="stack">
                <Image
                  className="admin-site-photo"
                  width={800}
                  height={480}
                  src={photo.imageUrl}
                  unoptimized
                  alt={photo.caption || `Dokumentasi unit ${unit.code}`}
                />
                <figcaption className="muted">
                  {photo.caption} ·{" "}
                  {fmtDate(photo.takenAt, unit.timezone, true)}
                </figcaption>
              </figure>
            )}
          </ListState>
        </section>
        <div className="admin-actions">
          {point && (
            <a
              className="button"
              href={`https://www.openstreetmap.org/?mlat=${point.latitude}&mlon=${point.longitude}#map=18/${point.latitude}/${point.longitude}`}
              target="_blank"
              rel="noreferrer"
            >
              Lihat di OpenStreetMap
            </a>
          )}
          <Link
            className="button button-primary"
            href={`/units/${encodeURIComponent(unit.id)}`}
          >
            Buka detail unit
          </Link>
        </div>
      </div>
    </AdminDialog>
  );
}

export function SitePlanPage({ adminId }: { adminId: string }) {
  const filter = useAdminUnits(24);
  const [selected, setSelected] = useState<Unit | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [editing, setEditing] = useState(false);
  const { units, page, setPage } = filter;
  const groups = new Map<string, Unit[]>();
  for (const unit of units.data) {
    const key = JSON.stringify([adminId, unit.projectId, unit.clusterId]);
    const entries = groups.get(key);
    if (entries) entries.push(unit);
    else groups.set(key, [unit]);
  }

  return (
    <div className="stack">
      <PageHeading
        title="Site Plan"
        description="Pilih unit pada peta atau denah blok untuk melihat progres dan foto terbaru."
        actions={
          <button
            className="button"
            type="button"
            aria-expanded={showMap}
            onClick={() => setShowMap(!showMap)}
          >
            {showMap ? "Sembunyikan peta" : "Tampilkan peta"}
          </button>
        }
      />
      <Panel>
        <UnitListFilter filter={filter} />
        <div className="admin-actions mt-2" aria-label="Legenda status unit">
          {Object.keys(scheduleLabels).map((status) => (
            <StatusBadge key={status} status={status} />
          ))}
        </div>
      </Panel>
      <Panel>
        <ListState
          loading={units.loading}
          error={units.error}
          empty={!units.data.length}
          onRetry={units.reload}
        >
          {showMap &&
            (filter.projectId ? (
              <SiteMap units={units.data} onChoose={setSelected} />
            ) : (
              <p className="admin-summary">
                Pilih proyek untuk menampilkan posisi unit pada peta.
              </p>
            ))}
          <div className="admin-actions">
            <button className="button" type="button" aria-pressed={editing}
              onClick={() => setEditing(!editing)}>
              {editing ? "Selesai" : "Atur posisi"}
            </button>
            {editing && (
              <p className="muted">
                Seret unit atau gunakan tombol panah. Jika kotak terisi, kedua unit bertukar posisi.
                Posisi tersimpan otomatis di browser ini.
              </p>
            )}
          </div>
          <div className="admin-site-plan mt-2">
            {Array.from(groups, ([key, entries]) => {
              const { projectName, clusterName, blockName } = entries[0];
              const name = [projectName, clusterName, blockName && `Blok ${blockName}`]
                .filter(Boolean).join(" · ");
              return (
                <section className="admin-site-cluster" key={key}>
                  <h3>{name || "Unit"}</h3>
                  <SitePlots
                    units={entries}
                    storageKey={`mcpro:site-plan:${key}`}
                    editing={editing}
                    onChoose={setSelected}
                    labels={scheduleLabels}
                  />
                </section>
              );
            })}
          </div>
          <Pagination
            page={page}
            totalPages={units.pagination?.totalPages ?? 1}
            onChange={setPage}
          />
        </ListState>
      </Panel>
      {selected && (
        <PlotDetail unit={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
