/** Pure rules of the plan editor: sizes, overlaps, walls and the doors and windows on them, reading a saved layout. */
import { itemById } from "@/modules/office-designer/data/items";
import { emptyRoom } from "@/modules/office-designer/data/presets";
import type { Column, Door, FloorZone, FurnitureItem, Layout, Opening, OpeningKind, Placed, Shape2D, ShapeKind, Wall } from "@/modules/office-designer/data/types";
import { clamp } from "@/lib/utils";
import type { Strings } from "../i18n";
import type { Tool } from "./draw-panel";
import { GRID, OPENING_KINDS, project, wallAngle, type Pt } from "./geometry";
import { SHAPE_KINDS } from "./shapes";

export const MARGIN = 50; // cm of free space drawn around the plan

/** Floor coverings and things that sit on a desk do not collide with furniture. */
export const ignoresOverlap = (item: FurnitureItem) => item.subcategory === "rug" || item.category === "tech" || (item.category === "plants" && item.widthCm <= 30);

export type Box = { x: number; y: number; w: number; h: number };
export const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Drawn size of a piece after its scale. */
export const sized = (p: Placed, item: FurnitureItem) => ({ w: Math.round(item.widthCm * (p.scale ?? 1)), d: Math.round(item.depthCm * (p.scale ?? 1)) });

/** The footprint on the floor (rotation swaps width and depth at 90° / 270°). */
export function footprint(p: Placed, item: FurnitureItem): Box {
  const turned = p.rotation === 90 || p.rotation === 270;
  const { w, d } = sized(p, item);
  return { x: p.x, y: p.y, w: turned ? d : w, h: turned ? w : d };
}

export const SCALE_MIN = 0.5;
export const SCALE_MAX = 2;
export const grow = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + by * 2, h: b.h + by * 2 });

export const uid = () => Math.random().toString(36).slice(2, 10);
export const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
export const ROT = [0, 90, 180, 270] as const;

/** A layout's walls; older layouts without any are a plain rectangle. */
export const wallsOf = (l: Layout) => l.walls ?? emptyRoom(l.roomWidthCm, l.roomLengthCm).walls!;
export const floorsOf = (l: Layout): FloorZone[] => l.floors ?? [{ x: 0, y: 0, w: l.roomWidthCm, h: l.roomLengthCm, kind: "tile" }];
/** Still just the empty starter room, so a size change can redraw its walls. */
export const isPlainRoom = (l: Layout) => !l.openings?.length && !l.doors?.length && JSON.stringify(l.walls) === JSON.stringify(emptyRoom(l.roomWidthCm, l.roomLengthCm).walls);

/**
 * Accepts only a well-formed layout (walls, doors, openings, columns and floors are optional). Pieces whose item
 * is unknown here (an uploaded piece that was removed) are skipped.
 */
export function parseLayout(v: unknown): Layout | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!isNum(o.roomWidthCm) || !isNum(o.roomLengthCm) || !Array.isArray(o.placed)) return null;
  const placed: Placed[] = [];
  for (const p of o.placed as Record<string, unknown>[]) {
    if (!p || typeof p.itemId !== "string" || !isNum(p.x) || !isNum(p.y)) return null;
    if (!itemById(p.itemId)) continue;
    const rotation = ROT.includes(p.rotation as Placed["rotation"]) ? (p.rotation as Placed["rotation"]) : 0;
    const scale = isNum(p.scale) ? clamp(p.scale, SCALE_MIN, SCALE_MAX) : 1;
    placed.push({ uid: typeof p.uid === "string" ? p.uid : uid(), itemId: p.itemId, x: p.x, y: p.y, rotation, ...(scale !== 1 && { scale }), ...(p.mirror === true && { mirror: true }) });
  }
  const list = <T,>(x: unknown, ok: (e: Record<string, unknown>) => boolean): T[] | undefined =>
    Array.isArray(x) ? (x.filter((e) => e && typeof e === "object" && ok(e as Record<string, unknown>)) as T[]) : undefined;
  return {
    roomWidthCm: clamp(o.roomWidthCm, 100, 5000),
    roomLengthCm: clamp(o.roomLengthCm, 100, 5000),
    placed,
    walls: list<Wall>(o.walls, (w) => [w.x1, w.y1, w.x2, w.y2, w.thickness].every(isNum)),
    doors: list<Door>(o.doors, (d) => [d.x, d.y, d.width].every(isNum) && ROT.includes(d.rotation as Door["rotation"])),
    floors: list<FloorZone>(o.floors, (f) => [f.x, f.y, f.w, f.h].every(isNum) && ["tile", "wet", "wood", "deck"].includes(f.kind as string)),
    openings: list<Opening>(o.openings, (e) => typeof e.id === "string" && [e.x, e.y, e.angle, e.width, e.thickness].every(isNum) && OPENING_KINDS.includes(e.kind as OpeningKind)),
    columns: list<Column>(o.columns, (c) => typeof c.id === "string" && [c.x, c.y, c.size].every(isNum)),
    shapes: list<Shape2D>(o.shapes, (e) => typeof e.id === "string" && SHAPE_KINDS.includes(e.kind as ShapeKind) && [e.x1, e.y1, e.x2, e.y2, e.width].every(isNum) && typeof e.color === "string"),
  };
}

/** What is selected besides furniture: a wall (by index), a door / window, or a column. */
export type Pick = { kind: "wall"; index: number } | { kind: "opening"; id: string } | { kind: "column"; id: string } | { kind: "floor"; index: number } | { kind: "shape"; id: string } | null;
export const FLOOR_KINDS: FloorZone["kind"][] = ["tile", "wood", "wet", "deck"];

/** A drag in progress on the plan. */
export type Gesture =
  | { type: "item"; uid: string; dx: number; dy: number; moved: boolean }
  | { type: "wall"; index: number; start: Pt; walls: Wall[]; links: { index: number; end: 1 | 2; of: 1 | 2 }[]; on: Attached; moved: boolean }
  | { type: "end"; index: number; end: 1 | 2; walls: Wall[]; links: { index: number; end: 1 | 2 }[]; on: Attached; moved: boolean }
  | { type: "opening"; id: string; moved: boolean }
  | { type: "column"; id: string; dx: number; dy: number; moved: boolean }
  | { type: "shape"; id: string; start: Pt; from: Shape2D; moved: boolean };

export const isOpeningTool = (t: Tool): t is OpeningKind => OPENING_KINDS.includes(t as OpeningKind);
export const isShapeTool = (t: Tool): t is ShapeKind => SHAPE_KINDS.includes(t as ShapeKind);
export const snapGrid = (p: Pt): Pt => ({ x: Math.round(p.x / GRID) * GRID, y: Math.round(p.y / GRID) * GRID });

/** Which wall each door / window sits on, and where along it (so it can follow the wall when the wall moves). */
export type Attached = { id: string; index: number; t: number }[];
export function attach(openings: Opening[] | undefined, walls: Wall[]): Attached {
  const out: Attached = [];
  for (const o of openings ?? []) {
    const index = walls.findIndex((w) => project(o, w).d < 1);
    if (index >= 0) out.push({ id: o.id, index, t: project(o, walls[index]).t });
  }
  return out;
}
export const openingsOn = (l: Layout, index: number) => attach(l.openings, wallsOf(l)).filter((a) => a.index === index);

/** Puts doors and windows back on their (moved) walls at their place along them. */
export function refit(openings: Opening[] | undefined, walls: Wall[], on: Attached) {
  if (!openings || !on.length) return openings;
  return openings.map((o) => {
    const at = on.find((x) => x.id === o.id);
    const w = at && walls[at.index];
    return w ? { ...o, x: w.x1 + at.t * (w.x2 - w.x1), y: w.y1 + at.t * (w.y2 - w.y1), angle: wallAngle(w), thickness: w.thickness } : o;
  });
}

/** A piece in the plan with its catalog item. */
export type PlacedItem = { p: Placed; item: FurnitureItem };

/** Red: an item whose footprint overlaps another item, or whose clearance zone covers another item. */
export function findConflicts(placedItems: PlacedItem[], showClearance: boolean) {
  const bad = new Set<string>();
  const solid = placedItems.filter(({ item }) => !ignoresOverlap(item));
  for (let i = 0; i < solid.length; i++) {
    for (let j = 0; j < solid.length; j++) {
      if (i === j) continue;
      const a = solid[i];
      const b = solid[j];
      const fa = footprint(a.p, a.item);
      const fb = footprint(b.p, b.item);
      if (overlap(fa, fb) || (showClearance && overlap(grow(fa, a.item.clearanceCm), fb))) {
        bad.add(a.p.uid);
        bad.add(b.p.uid);
      }
    }
  }
  return bad;
}

/** Floor area the furniture takes, in m² (rugs do not count). */
export const usedArea = (placedItems: PlacedItem[]) =>
  placedItems.filter(({ item }) => item.subcategory !== "rug").reduce((sum, { p, item }) => {
    const f = footprint(p, item);
    return sum + (f.w * f.h) / 10000;
  }, 0);

/** The hint above the plan for the tool in hand. */
export function toolHint(tool: Tool, t: Strings) {
  if (tool === "select") return t.hintSelect;
  if (tool === "wall" || tool === "glass") return t.hintWall;
  if (tool === "room") return t.hintRoom;
  if (isOpeningTool(tool)) return t.hintOpening;
  if (tool === "text") return t.hintText;
  if (isShapeTool(tool)) return t.hintShape;
  return t.hintColumn;
}
