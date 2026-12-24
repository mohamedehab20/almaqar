import type { Column, FloorZone, FurnitureItem, Layout, Opening, Shape2D, Wall } from "@/modules/office-designer/data/types";
import { clamp } from "@/lib/utils";
import { useDesignerText } from "../i18n";
import { TopViewIcon } from "../top-view-icon";
import { DOOR_KINDS, WINDOW_KINDS, wallLength } from "./geometry";
import { FLOOR_KINDS, floorsOf, sized, type Pick, type PlacedItem } from "./layout-model";
import { ShapeInspector } from "./shapes";

/** The right panel: the properties of whatever is selected (a wall, a door or window, a floor, a column, a shape, a piece). */
export function Inspector({
  pick,
  pickedWall,
  pickedOpening,
  pickedColumn,
  pickedShape,
  floors,
  sel,
  shadow,
  name,
  setWallLength,
  editWall,
  editOpening,
  editColumn,
  editShape,
  deletePick,
  commit,
  rotate,
  duplicate,
  remove,
}: {
  pick: Pick;
  pickedWall: Wall | null;
  pickedOpening: Opening | null;
  pickedColumn: Column | null;
  pickedShape: Shape2D | null;
  floors: FloorZone[];
  sel: PlacedItem | null;
  shadow: boolean;
  name: (item: FurnitureItem) => string;
  setWallLength: (index: number, len: number) => void;
  editWall: (index: number, change: (w: Wall) => Wall) => void;
  editOpening: (id: string, change: (o: Opening) => Opening) => void;
  editColumn: (id: string, change: (c: Column) => Column) => void;
  editShape: (id: string, change: (x: Shape2D) => Shape2D) => void;
  deletePick: () => void;
  commit: (change: (l: Layout) => Layout) => void;
  rotate: (id: string) => void;
  duplicate: (id: string) => void;
  remove: (id: string) => void;
}) {
  const { t } = useDesignerText();
  return (
    <aside className="plan-inspector">
      {pickedWall && pick?.kind === "wall" ? (
        <>
          <h3>{t.wallProps}</h3>
          <div className="props">
            <label>
              {t.lengthCm}
              <input className="input" type="number" min={10} max={5000} value={Math.round(wallLength(pickedWall))} onChange={(e) => setWallLength(pick.index, Number(e.target.value))} />
            </label>
            <label>
              {t.thicknessCm}
              <input
                className="input"
                type="number"
                min={2}
                max={60}
                value={pickedWall.thickness}
                onChange={(e) => {
                  const th = clamp(Number(e.target.value) || 2, 2, 60);
                  editWall(pick.index, (w) => ({ ...w, thickness: th }));
                }}
              />
            </label>
            <label className="toggle">
              <input type="checkbox" checked={!!pickedWall.glass} onChange={(e) => editWall(pick.index, (w) => ({ ...w, glass: e.target.checked || undefined }))} />
              {t.glass}
            </label>
            <button type="button" className="btn btn-danger" onClick={deletePick}>
              {t.remove}
            </button>
          </div>
        </>
      ) : pickedOpening ? (
        <>
          <h3>{DOOR_KINDS.includes(pickedOpening.kind) ? t.door : t.window}</h3>
          <div className="props">
            <div className="segmented" role="group">
              {(DOOR_KINDS.includes(pickedOpening.kind) ? DOOR_KINDS : WINDOW_KINDS).map((k) => (
                <button key={k} type="button" className={pickedOpening.kind === k ? "seg-on" : ""} aria-pressed={pickedOpening.kind === k} onClick={() => editOpening(pickedOpening.id, (o) => ({ ...o, kind: k }))}>
                  {{ single: t.singleDoor, double: t.doubleDoor, sliding: t.slidingDoor, window: t.windows, bay: t.bayWindow, french: t.frenchWindow }[k]}
                </button>
              ))}
            </div>
            <label>
              {t.width}
              <input
                className="input"
                type="number"
                min={40}
                max={400}
                value={pickedOpening.width}
                onChange={(e) => editOpening(pickedOpening.id, (o) => ({ ...o, width: clamp(Number(e.target.value) || 40, 40, 400) }))}
              />
            </label>
            <input
              type="range"
              dir="ltr"
              min={40}
              max={400}
              step={5}
              value={pickedOpening.width}
              onChange={(e) => editOpening(pickedOpening.id, (o) => ({ ...o, width: Number(e.target.value) }))}
              aria-label={t.width}
            />
            <div className="row-2">
              <button type="button" className="btn btn-ghost" onClick={() => editOpening(pickedOpening.id, (o) => ({ ...o, flip: !o.flip }))}>
                ⇅ {t.flipSide}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => editOpening(pickedOpening.id, (o) => ({ ...o, hinge: !o.hinge }))}>
                ⇆ {t.flipHinge}
              </button>
            </div>
            <button type="button" className="btn btn-danger" onClick={deletePick}>
              {t.remove}
            </button>
          </div>
        </>
      ) : pick?.kind === "floor" && floors[pick.index] ? (
        <>
          <h3>{t.floorProps}</h3>
          <div className="props">
            <p className="muted small" dir="ltr">
              {(floors[pick.index].w / 100).toFixed(2)} × {(floors[pick.index].h / 100).toFixed(2)} m
            </p>
            <div className="segmented" role="group">
              {FLOOR_KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  className={floors[pick.index].kind === k ? "seg-on" : ""}
                  aria-pressed={floors[pick.index].kind === k}
                  onClick={() => commit((l) => ({ ...l, floors: floorsOf(l).map((f, i) => (i === pick.index ? { ...f, kind: k } : f)) }))}
                >
                  {t.floorKinds[k]}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-danger" onClick={deletePick}>
              {t.remove}
            </button>
          </div>
        </>
      ) : pickedColumn ? (
        <>
          <h3>{t.columnProps}</h3>
          <div className="props">
            <label>
              {t.sizeCm}
              <input
                className="input"
                type="number"
                min={10}
                max={150}
                value={pickedColumn.size}
                onChange={(e) => editColumn(pickedColumn.id, (c) => ({ ...c, size: clamp(Number(e.target.value) || 10, 10, 150) }))}
              />
            </label>
            <label className="toggle">
              <input type="checkbox" checked={!!pickedColumn.round} onChange={(e) => editColumn(pickedColumn.id, (c) => ({ ...c, round: e.target.checked || undefined }))} />
              {t.round}
            </label>
            <button type="button" className="btn btn-danger" onClick={deletePick}>
              {t.remove}
            </button>
          </div>
        </>
      ) : pickedShape ? (
        <ShapeInspector
          s={pickedShape}
         
          change={(next) => editShape(pickedShape.id, next)}
          remove={deletePick}
        />
      ) : sel ? (
        <>
          <h3>{t.selected}</h3>
          <TopViewIcon item={sel.item} size={110} shadow={shadow} />
          <p className="inspector-name">{name(sel.item)}</p>
          <p className="muted small" dir="ltr">
            {sized(sel.p, sel.item).w} × {sized(sel.p, sel.item).d} cm · {sel.p.rotation}°{(sel.p.scale ?? 1) !== 1 && ` · ${Math.round((sel.p.scale ?? 1) * 100)}%`}
            {sel.p.mirror && " · ⇋"}
          </p>
          <div className="stack">
            <button type="button" className="btn btn-primary" onClick={() => rotate(sel.p.uid)}>
              {t.rotate}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => duplicate(sel.p.uid)}>
              {t.duplicate}
            </button>
            <button type="button" className="btn btn-danger" onClick={() => remove(sel.p.uid)}>
              {t.remove}
            </button>
          </div>
        </>
      ) : (
        <>
          <h3>{t.properties}</h3>
          <p className="muted small">{t.nothingSelected}</p>
        </>
      )}
    </aside>
  );
}
