"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import "leaflet/dist/leaflet.css";
import { MapUnit, PortfolioMapData } from "./models";
import styles from "./owner.module.css";

const colors = [
  { status: "pending", label: "Belum mulai", color: "#94a3b8" },
  { status: "on_track", label: "Berjalan", color: "#138273" },
  { status: "delayed", label: "Terlambat", color: "#c94239" },
  { status: "completed", label: "Selesai", color: "#315fd1" },
];

function mapColor(unit: MapUnit) {
  if (unit.scheduleStatus === "delayed") return colors[2].color;
  if (unit.scheduleStatus === "completed" || unit.overallProgress === 100) return colors[3].color;
  return unit.overallProgress > 0 ? colors[1].color : colors[0].color;
}

function osmPoint(latitude: number, longitude: number) {
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`;
}

export function PortfolioMap({ data, projectId, onProjectChange }: {
  data: PortfolioMapData; projectId: string; onProjectChange: (projectId: string) => void;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [loadRequested, setLoadRequested] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  const sites = projectId ? data.projects.filter((project) => project.id === projectId) : data.projects;

  useEffect(() => {
    const host = wrapper.current;
    if (!host || !loadRequested) return;
    let active = true;
    let removeMap: (() => void) | undefined;

    void import("leaflet").then((L) => {
      if (!active) return;
      const projects = data.projects.filter((project) => !projectId || project.id === projectId);
      const units = projectId ? data.units.filter((unit) => unit.projectId === projectId) : [];
      if (!projects.length) return;

      const map = L.map(host, { scrollWheelZoom: false, preferCanvas: true, zoomControl: false });
      removeMap = () => map.remove();
      L.control.zoom({ zoomInTitle: "Perbesar peta", zoomOutTitle: "Perkecil peta" }).addTo(map);
      const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      });
      tiles.on("tileerror", () => { if (active) setTilesUnavailable(true); });
      tiles.on("tileload", () => { if (active) setTilesUnavailable(false); });
      tiles.addTo(map);

      const bounds = L.latLngBounds(projects.map(({ latitude, longitude }) => [latitude, longitude]));
      for (const project of projects) {
        const node = document.createElement("div");
        const heading = document.createElement("strong");
        heading.textContent = project.name;
        const detail = document.createElement("a");
        detail.href = `/units?projectId=${encodeURIComponent(project.id)}`;
        detail.textContent = `Lihat ${project.totalUnits} unit`;
        node.append(heading, document.createElement("br"), detail);
        L.circleMarker([project.latitude, project.longitude], {
          radius: 11, color: "#081424", fillColor: "#D4A853", fillOpacity: 1, weight: 2,
        }).addTo(map).bindPopup(node);
      }
      for (const unit of units) {
        const position: [number, number] = [unit.latitude, unit.longitude];
        bounds.extend(position);
        const link = document.createElement("a");
        link.href = `/units/${encodeURIComponent(unit.id)}`;
        link.textContent = `${unit.code} · ${unit.overallProgress}%`;
        L.circleMarker(position, {
          radius: 7, color: "#ffffff", fillColor: mapColor(unit), fillOpacity: .86, weight: 1,
        }).addTo(map).bindPopup(link);
      }
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: projectId ? 17 : 14 });
    }).catch(() => {
      if (active) setMapError(true);
    });

    return () => {
      active = false;
      removeMap?.();
    };
  }, [data, projectId, loadRequested]);

  if (!sites.length) {
    return <div className={styles.empty}>Belum ada koordinat proyek untuk ditampilkan.</div>;
  }

  return (
    <div className={styles.mapSection}>
      {loadRequested && <div ref={wrapper} role="region" className={styles.mapCanvas} aria-label="Peta lokasi proyek" />}
      {!loadRequested && (
        <button type="button" className="button button-ghost" onClick={() => setLoadRequested(true)}>
          Tampilkan peta interaktif
        </button>
      )}
      {mapError && <p role="alert">Peta gagal dimuat. Lokasi proyek tetap tersedia di daftar berikut.</p>}
      {tilesUnavailable && <p className={styles.panelContext} role="status">Latar peta tidak tersedia. Coba buka lokasi di OpenStreetMap.</p>}
      {projectId && (
        <div className={styles.chartLegend}>
          {colors.map(({ label, color, status }) => <span key={status}><i style={{ backgroundColor: color }} /> {label}</span>)}
        </div>
      )}
      <ul className={styles.mapSites}>
        {sites.map((site) => (
          <li key={site.id}>
            <div>
              <Link href={`/units?projectId=${encodeURIComponent(site.id)}`}>{site.name}</Link>
              <span>{site.totalUnits} unit · {site.delayedUnits} terlambat</span>
            </div>
            <div className={styles.mapActions}>
              {!projectId && <button type="button" className={styles.link} onClick={() => onProjectChange(site.id)}>Peta unit</button>}
              <a href={osmPoint(site.latitude, site.longitude)} target="_blank" rel="noreferrer">Lokasi OSM</a>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
