import { useState, useSyncExternalStore, type PointerEvent } from "react";
import { notify } from "@/lib/apiClient";
import { fmtNumber } from "@/lib/format";
import type { Unit } from "@/lib/models";

const columns = 6;
const rows = 6;
const capacity = columns * rows;
type Positions = Record<string, number>;

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function snapshot(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function readPositions(raw: string | null): Positions {
  try {
    const saved = JSON.parse(raw ?? "{}");
    return Object.fromEntries(Object.entries(saved).filter(([, cell]) =>
      typeof cell === "number" && Number.isInteger(cell) && cell >= 0 && cell < capacity
    )) as Positions;
  } catch {
    return {};
  }
}

function placeUnits(units: Unit[], saved: Positions) {
  const cells = new Map<number, Unit>();
  const unplaced: Unit[] = [];
  for (const unit of units) {
    const cell = saved[unit.id];
    if (Number.isInteger(cell) && !cells.has(cell)) cells.set(cell, unit);
    else unplaced.push(unit);
  }
  // Keep positions belonging to filtered-out units free when space permits.
  const reserved = new Set(Object.values(saved));
  let next = 0;
  for (const unit of unplaced) {
    while (next < capacity && reserved.has(next)) next++;
    if (next >= capacity) next = 0;
    while (cells.has(next)) next++;
    cells.set(next++, unit);
  }
  return cells;
}

export function SitePlots({ units, storageKey, editing, onChoose, labels }: {
  units: Unit[];
  storageKey: string;
  editing: boolean;
  onChoose: (unit: Unit) => void;
  labels: Record<Unit["scheduleStatus"], string>;
}) {
  const raw = useSyncExternalStore(subscribe, () => snapshot(storageKey), () => null);
  const [unsaved, setUnsaved] = useState<Positions | null>(null);
  const saved = unsaved ?? readPositions(raw);
  const [drag, setDrag] = useState<{ from: number; over: number; pointer: number } | null>(null);
  const cells = placeUnits(units, saved);
  const height = editing ? rows : Math.floor(Math.max(...cells.keys()) / columns) + 1;

  function move(from: number, to: number) {
    const unit = cells.get(from);
    if (!unit || to < 0 || to >= capacity || from === to) return;
    const other = cells.get(to);
    cells.delete(from);
    cells.set(to, unit);
    if (other) cells.set(from, other);
    const updated = { ...saved };
    for (const [id, cell] of Object.entries(saved)) {
      if (cell === to && !other) updated[id] = from;
    }
    for (const [cell, entry] of cells) updated[entry.id] = cell;

    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
      setUnsaved(null);
      window.dispatchEvent(new StorageEvent("storage", { key: storageKey }));
    } catch {
      setUnsaved(updated);
      notify("Posisi tidak dapat disimpan di browser ini.", "error");
    }
  }

  function target(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    if (x < 0 || x >= 1 || y < 0 || y >= 1) return -1;
    return Math.floor(y * rows) * columns + Math.floor(x * columns);
  }

  return (
    <div className="admin-site-scroll">
      <div
        className="admin-site-plots"
        data-editing={editing}
        style={{ gridTemplateColumns: `repeat(${columns}, 120px)`, gridTemplateRows: `repeat(${height}, 96px)` }}
        onPointerMove={(event) => {
          if (drag?.pointer === event.pointerId) setDrag({ ...drag, over: target(event) });
        }}
        onPointerUp={(event) => {
          if (drag?.pointer !== event.pointerId) return;
          move(drag.from, target(event));
          setDrag(null);
        }}
        onLostPointerCapture={() => setDrag(null)}
      >
        {Array.from(cells, ([cell, unit]) => (
          <button
            className="admin-site-plot"
            key={unit.id}
            type="button"
            style={{ gridColumn: cell % columns + 1, gridRow: Math.floor(cell / columns) + 1 }}
            data-status={unit.scheduleStatus}
            data-dragging={drag?.from === cell}
            aria-label={`Unit ${unit.code}, ${labels[unit.scheduleStatus]}, progres ${unit.overallProgress}%`}
            onClick={() => { if (!editing) onChoose(unit); }}
            onPointerDown={(event) => {
              if (!editing || !event.isPrimary || event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              setDrag({ from: cell, over: cell, pointer: event.pointerId });
            }}
            onKeyDown={(event) => {
              if (!editing) return;
              const offsets: Record<string, number> = {
                ArrowUp: -columns, ArrowDown: columns,
                ArrowLeft: cell % columns ? -1 : 0,
                ArrowRight: cell % columns === columns - 1 ? 0 : 1,
              };
              if (Object.hasOwn(offsets, event.key)) {
                event.preventDefault();
                move(cell, cell + offsets[event.key]);
                event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
              }
            }}
          >
            <strong>{unit.code}</strong>
            <span>{fmtNumber(unit.overallProgress, 1)}%</span>
          </button>
        ))}
        {drag && drag.over >= 0 && (
          <div className="admin-site-drop" aria-hidden="true"
            style={{ gridColumn: drag.over % columns + 1, gridRow: Math.floor(drag.over / columns) + 1 }}>
            {cells.get(drag.from)?.code}
          </div>
        )}
      </div>
    </div>
  );
}
