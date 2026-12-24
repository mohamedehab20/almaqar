import type { Dispatch, SetStateAction } from "react";
import { emptyRoom, sampleOffice } from "@/modules/office-designer/data/presets";
import type { Layout } from "@/modules/office-designer/data/types";
import { useDesignerText } from "../i18n";

/** Above the plan: presets, size, zoom, clearance zones and shadows. */
export function PlanToolbar({
  loadPreset,
  W,
  L,
  setSize,
  zoom,
  setZoom,
  showClearance,
  setShowClearance,
  shadow,
  setShadow,
}: {
  loadPreset: (layout: Layout) => void;
  W: number;
  L: number;
  setSize: (width: number, length: number) => void;
  zoom: number;
  setZoom: Dispatch<SetStateAction<number>>;
  showClearance: boolean;
  setShowClearance: (v: boolean) => void;
  shadow: boolean;
  setShadow: (v: boolean) => void;
}) {
  const { t } = useDesignerText();
  return (
    <div className="toolbar wrap">
      <button type="button" className="btn btn-ghost" onClick={() => loadPreset(sampleOffice())}>
        {t.sample}
      </button>
      <button type="button" className="btn btn-ghost" onClick={() => loadPreset(emptyRoom(600, 400))}>
        {t.empty}
      </button>
      <label className="field-inline">
        {t.width}
        <input className="input num" type="number" min={100} max={5000} step={10} value={W} onChange={(e) => setSize(Number(e.target.value), L)} />
      </label>
      <label className="field-inline">
        {t.length}
        <input className="input num" type="number" min={100} max={5000} step={10} value={L} onChange={(e) => setSize(W, Number(e.target.value))} />
      </label>
      <span className="field-inline">
        <button type="button" className="btn btn-ghost sq" onClick={() => setZoom((z) => Math.max(0.3, +(z - 0.1).toFixed(2)))} aria-label="−">
          −
        </button>
        <span dir="ltr" className="zoom">
          {Math.round(zoom * 100)}%
        </span>
        <button type="button" className="btn btn-ghost sq" onClick={() => setZoom((z) => Math.min(3, +(z + 0.1).toFixed(2)))} aria-label="+">
          +
        </button>
      </span>
      <label className="toggle">
        <input type="checkbox" checked={showClearance} onChange={(e) => setShowClearance(e.target.checked)} />
        {t.clearance}
      </label>
      <label className="toggle">
        <input type="checkbox" checked={shadow} onChange={(e) => setShadow(e.target.checked)} />
        {t.shadows}
      </label>
    </div>
  );
}

/** Under the plan: portrait or landscape, and quarter turns. */
export function PlanOrientation({ portrait, turnPlan, W, L }: { portrait: boolean; turnPlan: (cw: boolean) => void; W: number; L: number }) {
  const { t } = useDesignerText();
  return (
    <div className="plan-orient">
      <span className="muted small">{t.orientation}</span>
      <div className="segmented orient-seg" role="group" aria-label={t.orientation}>
        <button type="button" className={portrait ? "seg-on" : ""} aria-pressed={portrait} onClick={() => !portrait && turnPlan(true)}>
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden>
            <rect x="5" y="2" width="10" height="16" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
          </svg>
          {t.portrait}
        </button>
        <button type="button" className={!portrait ? "seg-on" : ""} aria-pressed={!portrait} onClick={() => portrait && turnPlan(true)}>
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden>
            <rect x="2" y="5" width="16" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
          </svg>
          {t.landscape}
        </button>
      </div>
      <button type="button" className="btn btn-ghost btn-small" onClick={() => turnPlan(false)} title={t.turnLeft}>
        ⟲ {t.turnLeft}
      </button>
      <button type="button" className="btn btn-ghost btn-small" onClick={() => turnPlan(true)} title={t.turnRight}>
        ⟳ {t.turnRight}
      </button>
      <span className="muted small" dir="ltr">
        {(W / 100).toFixed(2)} × {(L / 100).toFixed(2)} m
      </span>
    </div>
  );
}

/** How many pieces, the floor they take, and how many overlap. */
export function PlanStatus({ count, usedM2, W, L, overlaps }: { count: number; usedM2: number; W: number; L: number; overlaps: number }) {
  const { t } = useDesignerText();
  return (
    <div className="statusbar">
      <span>
        {t.count}: <b>{count}</b>
      </span>
      <span>
        {t.area}:{" "}
        <b dir="ltr">
          {usedM2.toFixed(2)} / {((W * L) / 10000).toFixed(2)} m²
        </b>
      </span>
      <span className={overlaps ? "danger" : ""}>
        {t.overlaps}: <b>{overlaps}</b>
      </span>
    </div>
  );
}
