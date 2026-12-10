"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type { Unit } from "@/lib/models";

function mapPoints(units: Unit[]) {
  return units.flatMap((unit) => {
    const latitude = unit.coordinate?.latitude ?? unit.latitude;
    const longitude = unit.coordinate?.longitude ?? unit.longitude;
    if (latitude == null || longitude == null || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];
    return [{ unit, latitude, longitude }];
  });
}

export function SiteMap({ units, onChoose }: { units: Unit[]; onChoose: (unit: Unit) => void }) {
  const node = useRef<HTMLDivElement>(null);
  const [availability, setAvailability] = useState<"ready" | "tiles" | "error">("ready");
  const pointCount = mapPoints(units).length;

  useEffect(() => {
    const host = node.current;
    const points = mapPoints(units);
    if (!host || !points.length) return;
    let mounted = true;
    let dispose: (() => void) | undefined;

    void import("leaflet").then((leaflet) => {
      if (!mounted) return;
      const map = leaflet.map(host, { scrollWheelZoom: false });
      dispose = () => map.remove();
      leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).on("tileerror", () => { if (mounted) setAvailability("tiles"); }).addTo(map);

      const bounds = leaflet.latLngBounds(points.map(({ latitude, longitude }) => [latitude, longitude]));
      for (const { unit, latitude, longitude } of points) {
        const label = document.createElement("span");
        label.textContent = unit.code;
        const icon = leaflet.divIcon({
          html: label,
          className: `admin-leaflet-marker admin-leaflet-marker-${unit.scheduleStatus}`,
          iconSize: [46, 28],
          iconAnchor: [23, 14],
        });
        const title = [unit.code, unit.projectName, unit.blockName].filter(Boolean).join(" · ");
        leaflet.marker([latitude, longitude], { icon, title, alt: title })
          .on("click", () => onChoose(unit)).addTo(map);
      }
      map.fitBounds(bounds, { maxZoom: 18, padding: [32, 32] });
    }).catch(() => {
      if (mounted) setAvailability("error");
    });

    return () => {
      mounted = false;
      dispose?.();
    };
  }, [onChoose, units]);

  if (!pointCount) return <p className="muted">Belum ada koordinat unit pada halaman ini.</p>;
  return (
    <>
      <div ref={node} className="admin-site-map" role="region" aria-label="Peta posisi unit" />
      {availability !== "ready" && <p className="muted" role="status">
        {availability === "tiles" ? "Latar OpenStreetMap gagal dimuat. Titik unit masih dapat dipilih." : "Peta gagal dimuat. Pilih unit dari denah di bawah."}
      </p>}
    </>
  );
}
