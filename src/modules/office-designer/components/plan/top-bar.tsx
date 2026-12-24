import type { Dispatch, RefObject, SetStateAction } from "react";
import { useDesignerText } from "../i18n";
import type { Tool } from "./draw-panel";

const ICON: Record<string, string> = {
  save: "M5 4h11l3 3v13H5z M8 4v5h7V4 M8 20v-6h8v6",
  undo: "M9 7L4 12l5 5 M4 12h11a5 5 0 0 1 0 10h-3",
  redo: "M15 7l5 5-5 5 M20 12H9a5 5 0 0 0 0 10h3",
  clear: "M14 4l6 6-9 9H6l-3-3z M9 9l6 6 M11 19h9",
  open: "M3 7h6l2 2h10v10H3z",
  export: "M12 3v12 M7 8l5-5 5 5 M4 15v5h16v-5",
  draw: "M4 20h4L19 9l-4-4L4 16z M13 7l4 4 M3 3h6 M3 3v6",
  furniture: "M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3 M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2z M5 18v2 M19 18v2",
  catalog: "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z",
};

/** What fills the editor under the top bar: the drawing tools, the furniture library, or the catalog. */
export type Mode = "draw" | "furniture" | "catalog";
const TopIcon = ({ name }: { name: string }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={ICON[name]} />
  </svg>
);

/** The pinned top bar: save, undo / redo, clear, open, export; and what fills the editor (draw, furniture, catalog). */
export function TopBar({
  save,
  savedFlash,
  undo,
  redo,
  canUndo,
  canRedo,
  clearAll,
  fileRef,
  importJson,
  exportOpen,
  setExportOpen,
  exportPng,
  exportJson,
  panel,
  setPanel,
  changeTool,
}: {
  save: () => void;
  savedFlash: boolean;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  clearAll: () => void;
  fileRef: RefObject<HTMLInputElement | null>;
  importJson: (file: File | undefined) => void;
  exportOpen: boolean;
  setExportOpen: Dispatch<SetStateAction<boolean>>;
  exportPng: () => void;
  exportJson: () => void;
  panel: Mode;
  setPanel: (mode: Mode) => void;
  changeTool: (tool: Tool) => void;
}) {
  const { t } = useDesignerText();
  return (
      <div className="plan-topbar">
        <div className="top-group" role="toolbar" aria-label={t.save}>
          <button type="button" className="top-btn" onClick={save}>
            <TopIcon name="save" />
            {savedFlash ? t.saved : t.save}
          </button>
          <span className="top-sep" />
          <button type="button" className="top-btn" onClick={undo} disabled={!canUndo}>
            <TopIcon name="undo" />
            {t.undo}
          </button>
          <button type="button" className="top-btn" onClick={redo} disabled={!canRedo}>
            <TopIcon name="redo" />
            {t.redo}
          </button>
          <button type="button" className="top-btn" onClick={clearAll}>
            <TopIcon name="clear" />
            {t.clearAll}
          </button>
          <span className="top-sep" />
          <button type="button" className="top-btn" onClick={() => fileRef.current?.click()}>
            <TopIcon name="open" />
            {t.open}
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => (importJson(e.target.files?.[0]), (e.target.value = ""))} />
          <div className="top-menu">
            <button type="button" className="top-btn" aria-expanded={exportOpen} onClick={() => setExportOpen((o) => !o)}>
              <TopIcon name="export" />
              {t.exportMenu} ▾
            </button>
            {exportOpen && (
              <div className="top-dropdown" role="menu">
                <button type="button" role="menuitem" onClick={() => (exportPng(), setExportOpen(false))}>
                  {t.exportPng}
                </button>
                <button type="button" role="menuitem" onClick={() => (exportJson(), setExportOpen(false))}>
                  {t.exportJson}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="top-group" role="tablist" aria-label={t.floorPlan}>
          {(["draw", "furniture", "catalog"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={panel === m}
              className={`top-btn${panel === m ? " top-on" : ""}`}
              onClick={() => {
                setPanel(m);
                if (m !== "draw") changeTool("select");
              }}
            >
              <TopIcon name={m} />
              {m === "draw" ? t.drawPlan : m === "furniture" ? t.furniturePlan : t.catalog}
            </button>
          ))}
        </div>
      </div>
  );
}
