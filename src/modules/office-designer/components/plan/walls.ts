/** Wall operations of the plan editor (pure): joined walls follow each other, doors and windows stay on their wall. */
import type { FloorZone, Layout, Wall } from "@/modules/office-designer/data/types";
import { WALL_THICKNESS, dist, type Pt } from "./geometry";
import { attach, openingsOn, refit, wallsOf } from "./layout-model";

type End = 1 | 2;
const endOf = (w: Wall, end: End): Pt => (end === 1 ? { x: w.x1, y: w.y1 } : { x: w.x2, y: w.y2 });

/** Changes one wall. Walls joined at a moved end follow it; doors and windows on the wall stay on it. */
export function editWallKeepingJoins(l: Layout, index: number, change: (w: Wall) => Wall): Layout {
  const list = wallsOf(l);
  const before = list[index];
  const after = change(before);
  const ends = [1, 2] as const;
  const next = list.map((w, i) => {
    if (i === index) return after;
    let out = w;
    for (const e of ends) {
      const old = endOf(before, e);
      const now = endOf(after, e);
      if (old.x === now.x && old.y === now.y) continue;
      if (dist(old, { x: w.x1, y: w.y1 }) < 1) out = { ...out, x1: now.x, y1: now.y };
      if (dist(old, { x: w.x2, y: w.y2 }) < 1) out = { ...out, x2: now.x, y2: now.y };
    }
    return out;
  });
  return { ...l, walls: next, openings: refit(l.openings, next, attach(l.openings, list)) };
}

/** Removes a wall with the doors and windows on it. The last wall of a drawn room takes the room's floor with it. */
export function withoutWall(l: Layout, index: number): Layout {
  const gone = new Set(openingsOn(l, index).map((o) => o.id));
  const room = wallsOf(l)[index]?.room;
  const rest = wallsOf(l).filter((_, i) => i !== index);
  const floors = room && !rest.some((w) => w.room === room) ? l.floors?.filter((f) => f.room !== room) : l.floors;
  return { ...l, walls: rest, floors, openings: l.openings?.filter((o) => !gone.has(o.id)) };
}

/** The other walls joined to either end of a wall (`of`: which end of the wall they meet). */
export function jointsOf(walls: Wall[], index: number) {
  const w = walls[index];
  const links: { index: number; end: End; of: End }[] = [];
  walls.forEach((o, i) => {
    if (i === index) return;
    for (const side of [1, 2] as const) {
      const p = endOf(w, side);
      if (dist(p, { x: o.x1, y: o.y1 }) < 1) links.push({ index: i, end: 1, of: side });
      if (dist(p, { x: o.x2, y: o.y2 }) < 1) links.push({ index: i, end: 2, of: side });
    }
  });
  return links;
}

/** The other walls joined at one end of a wall. */
export function jointsAt(walls: Wall[], index: number, end: End) {
  const p = endOf(walls[index], end);
  const links: { index: number; end: End }[] = [];
  walls.forEach((o, i) => {
    if (i === index) return;
    if (dist(p, { x: o.x1, y: o.y1 }) < 1) links.push({ index: i, end: 1 });
    if (dist(p, { x: o.x2, y: o.y2 }) < 1) links.push({ index: i, end: 2 });
  });
  return links;
}

/** A wall dragged by (dx, dy); the joined ends of other walls come along. */
export function moveWall(walls: Wall[], index: number, links: { index: number; end: End }[], dx: number, dy: number) {
  return walls.map((w, i) => {
    if (i === index) return { ...w, x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy };
    let out = w;
    for (const link of links.filter((k) => k.index === i)) out = link.end === 1 ? { ...out, x1: w.x1 + dx, y1: w.y1 + dy } : { ...out, x2: w.x2 + dx, y2: w.y2 + dy };
    return out;
  });
}

/** One end of a wall dragged to `p`; the walls joined there come along. */
export function moveWallEnd(walls: Wall[], index: number, end: End, links: { index: number; end: End }[], p: Pt) {
  return walls.map((w, i) => {
    const hit = i === index ? end : links.find((k) => k.index === i)?.end;
    if (!hit) return w;
    return hit === 1 ? { ...w, x1: p.x, y1: p.y } : { ...w, x2: p.x, y2: p.y };
  });
}

/** A room dragged from `a` to `b`: four walls and a wooden floor tied together by `id`. Null under 50 × 50 cm. */
export function drawnRoom(a: Pt, b: Pt, id: string): { walls: Wall[]; floor: FloorZone } | null {
  const x1 = Math.min(a.x, b.x);
  const y1 = Math.min(a.y, b.y);
  const x2 = Math.max(a.x, b.x);
  const y2 = Math.max(a.y, b.y);
  if (x2 - x1 < 50 || y2 - y1 < 50) return null;
  const th = WALL_THICKNESS;
  return {
    walls: [
      { x1, y1, x2, y2: y1, thickness: th, room: id },
      { x1: x2, y1, x2, y2, thickness: th, room: id },
      { x1: x2, y1: y2, x2: x1, y2, thickness: th, room: id },
      { x1, y1: y2, x2: x1, y2: y1, thickness: th, room: id },
    ],
    floor: { x: x1, y: y1, w: x2 - x1, h: y2 - y1, kind: "wood", room: id },
  };
}
