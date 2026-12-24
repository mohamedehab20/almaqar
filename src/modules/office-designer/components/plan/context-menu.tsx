import type { FurnitureItem } from "@/modules/office-designer/data/types";
import { useDesignerText } from "../i18n";
import { SCALE_MAX, SCALE_MIN, type PlacedItem } from "./layout-model";

/** The right-click menu on a piece: size, mirror, copy, rotate, remove. */
export function ContextMenu({
  menu,
  menuOf,
  setMenu,
  name,
  setScale,
  mirror,
  duplicate,
  rotate,
  remove,
}: {
  menu: { uid: string; x: number; y: number };
  menuOf: PlacedItem;
  setMenu: (menu: null) => void;
  name: (item: FurnitureItem) => string;
  setScale: (id: string, scale: number) => void;
  mirror: (id: string) => void;
  duplicate: (id: string) => void;
  rotate: (id: string) => void;
  remove: (id: string) => void;
}) {
  const { t } = useDesignerText();
  return (
    <>
      <div className="ctx-backdrop" onPointerDown={() => setMenu(null)} onContextMenu={(e) => (e.preventDefault(), setMenu(null))} />
      <div
        className="ctx-menu"
        role="menu"
        style={{ left: Math.min(menu.x, window.innerWidth - 240), top: Math.min(menu.y, window.innerHeight - 230) }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="ctx-title">{name(menuOf.item)}</div>
        <div className="ctx-row">
          <span>{t.scale}</span>
          <span className="ctx-scale" dir="ltr">
            <button type="button" className="btn btn-ghost sq" aria-label="−" onClick={() => setScale(menu.uid, (menuOf.p.scale ?? 1) - 0.1)} disabled={(menuOf.p.scale ?? 1) <= SCALE_MIN}>
              −
            </button>
            <span className="zoom">{Math.round((menuOf.p.scale ?? 1) * 100)}%</span>
            <button type="button" className="btn btn-ghost sq" aria-label="+" onClick={() => setScale(menu.uid, (menuOf.p.scale ?? 1) + 0.1)} disabled={(menuOf.p.scale ?? 1) >= SCALE_MAX}>
              +
            </button>
          </span>
        </div>
        <input
          className="ctx-slider"
          dir="ltr"
          type="range"
          min={SCALE_MIN * 100}
          max={SCALE_MAX * 100}
          step={5}
          value={Math.round((menuOf.p.scale ?? 1) * 100)}
          onChange={(e) => setScale(menu.uid, Number(e.target.value) / 100)}
          aria-label={t.scale}
        />
        {(menuOf.p.scale ?? 1) !== 1 && (
          <button type="button" role="menuitem" className="ctx-item muted" onClick={() => setScale(menu.uid, 1)}>
            {t.resetSize}
          </button>
        )}
        <button type="button" role="menuitem" className="ctx-item" onClick={() => mirror(menu.uid)}>
          {t.mirror} <kbd>M</kbd>
        </button>
        <button type="button" role="menuitem" className="ctx-item" onClick={() => (duplicate(menu.uid), setMenu(null))}>
          {t.copy}
        </button>
        <button type="button" role="menuitem" className="ctx-item" onClick={() => rotate(menu.uid)}>
          {t.rotateMenu} <kbd>R</kbd>
        </button>
        <button type="button" role="menuitem" className="ctx-item danger" onClick={() => (remove(menu.uid), setMenu(null))}>
          {t.remove}
        </button>
      </div>
    </>
  );
}
