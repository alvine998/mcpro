"use client";

import Image from "next/image";
import Link from "next/link";
import { useId, useState } from "react";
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

export function SitePlanPage() {
  const filter = useAdminUnits(24);
  const [selected, setSelected] = useState<Unit | null>(null);
  const [showMap, setShowMap] = useState(false);
  const mesh = useId();
  const { units, page, setPage } = filter;
  const groups = new Map<string, Unit[]>();
  for (const unit of units.data) {
    const name = [
      unit.projectName,
      unit.clusterName,
      unit.blockName && `Blok ${unit.blockName}`,
    ]
      .filter(Boolean)
      .join(" · ");
    const entries = groups.get(name);
    if (entries) entries.push(unit);
    else groups.set(name, [unit]);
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
          <div className="admin-site-plan">
            <svg aria-hidden="true">
              <defs>
                <pattern
                  id={mesh}
                  width="24"
                  height="24"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 24 0 L 0 0 0 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1"
                    opacity=".16"
                  />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill={`url(#${mesh})`} />
            </svg>
            {/*  */}
            <div className="admin-site-clusters">
              {Array.from(groups, ([name, entries]) => (
                <section className="admin-site-cluster" key={name}>
                  <h3>{name || "Unit"}</h3>
                  <div className="admin-site-plots">
                    {entries.map((unit) => (
                      <button
                        className="admin-site-plot"
                        type="button"
                        key={unit.id}
                        data-status={unit.scheduleStatus}
                        aria-label={`Unit ${unit.code}, ${scheduleLabels[unit.scheduleStatus]}, progres ${unit.overallProgress}%`}
                        onClick={() => setSelected(unit)}
                      >
                        <strong>{unit.code}</strong>
                        <span>{fmtNumber(unit.overallProgress, 1)}%</span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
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
