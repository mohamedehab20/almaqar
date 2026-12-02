"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { addCustomItems, isCustomItem, removeCustomItem, useCustomItems } from "@/modules/office-designer/data/custom";
import { itemById } from "@/modules/office-designer/data/items";
import { emptyRoom } from "@/modules/office-designer/data/presets";
import type { Category, Column, FurnitureItem, Layout, Opening, OpeningKind, Placed, Shape2D, Wall } from "@/modules/office-designer/data/types";
import { clamp } from "@/lib/utils";
import type { Lang, Strings } from "./i18n";
import { Catalog } from "./catalog";
import { DrawPanel, DROPPABLE, type Tool } from "./plan/draw-panel";
import { rotateLayout, rotatePlaced } from "./plan/rotate";
import { makeShape, moveShape } from "./plan/shapes";
import { COLUMN_SIZE, GRID, OPENING_WIDTH, WALL_THICKNESS, dist, onWall, snapPoint, wallLength, type Pt } from "./plan/geometry";
import { useItemPictures } from "@/modules/office-designer/data/raster";
import { UploadDialog } from "./upload-dialog";
import { SCALE_MAX, SCALE_MIN, attach, findConflicts, floorsOf, footprint, isOpeningTool, isPlainRoom, isShapeTool, parseLayout, refit, snapGrid, toolHint, uid, usedArea, wallsOf, type Gesture, type Pick } from "./plan/layout-model";
import { exportLayoutJson, exportPlanPng } from "./plan/export";
import { TopBar, type Mode } from "./plan/top-bar";
import { FurnitureLibrary } from "./plan/furniture-library";
import { PlanCanvas } from "./plan/plan-canvas";
import { PlanOrientation, PlanStatus, PlanToolbar } from "./plan/plan-bars";
import { ContextMenu } from "./plan/context-menu";
import { Inspector } from "./plan/inspector";
import { usePlanDocument, type DesignStore } from "./use-plan-document";
import { drawnRoom, editWallKeepingJoins, jointsAt, jointsOf, moveWall, moveWallEnd, withoutWall } from "./plan/walls";

export type { DesignStore };

/**
 * The office plan editor at true scale (1 unit = 1 cm). The top bar, pinned, has two groups: save, undo / redo,
 * clear, open, export; and what to show (drawing tools, furniture, catalog).
 * Left: "Draw Floor Plan" (walls, rooms, doors, windows, columns) or "Furniture Plan" (the furniture library).
 * Right: the properties of whatever is selected. Furniture: drag, R rotates, M mirrors, right-click for more.
 */
export function FloorPlan({ lang, t, shadow, setShadow, store }: { lang: Lang; t: Strings; shadow: boolean; setShadow: (v: boolean) => void; store: DesignStore }) {
  const { layout, setLayout, loaded, access, message, setMessage, savedFlash, persist, record, commit, canUndo, canRedo, ...history } = usePlanDocument(store, t);
  const [zoom, setZoom] = useState(0.62); // screen px per cm
  const [showClearance, setShowClearance] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [pick, setPick] = useState<Pick>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "all">("all");
  const [hoverDrop, setHoverDrop] = useState(false);
  const [menu, setMenu] = useState<{ uid: string; x: number; y: number } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [panel, setPanel] = useState<Mode>("draw");
  const [tool, setTool] = useState<Tool>("select");
  const [draft, setDraft] = useState<Pt | null>(null); // where the wall being drawn starts
  const [chainStart, setChainStart] = useState<Pt | null>(null);
  const [roomStart, setRoomStart] = useState<Pt | null>(null);
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const custom = useCustomItems();
  const svgRef = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const deselect = () => {
    setSelected(null);
    setPick(null);
    setMenu(null);
  };
  const undo = () => {
    if (history.undo()) deselect();
  };
  const redo = () => {
    if (history.redo()) deselect();
  };

  const { roomWidthCm: W, roomLengthCm: L } = layout;
  const walls = wallsOf(layout);
  const floors = floorsOf(layout);
  const openings = layout.openings ?? [];
  const columns = layout.columns ?? [];
  const reach = 14 / zoom; // snapping distance: 14 screen px
  const placedItems = useMemo(() => layout.placed.map((p) => ({ p, item: itemById(p.itemId)! })).filter((x) => x.item), [layout.placed]);
  // Pieces in the plan are turned and flipped, so they use bitmaps of the drawings (see data/raster.ts)
  const placedKinds = useMemo(() => [...new Map(placedItems.map(({ item }) => [item.id, item])).values()], [placedItems]);
  useItemPictures(placedKinds);

  const conflicts = useMemo(() => findConflicts(placedItems, showClearance), [placedItems, showClearance]);
  const usedM2 = usedArea(placedItems);

  /** Screen point → plan cm (the SVG's own coordinate system). */
  const toCm = useCallback((clientX: number, clientY: number) => {
    const m = svgRef.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const pt = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { x: pt.x, y: pt.y };
  }, []);
  const inPlan = (p: Pt): Pt => ({ x: clamp(p.x, 0, W), y: clamp(p.y, 0, L) });

  // ---------- Furniture ----------
  const keepInRoom = useCallback(
    (p: Placed): Placed => {
      const f = footprint(p, itemById(p.itemId)!);
      return { ...p, x: Math.round(clamp(p.x, 0, Math.max(0, W - f.w))), y: Math.round(clamp(p.y, 0, Math.max(0, L - f.h))) };
    },
    [W, L],
  );
  const update = (id: string, change: (p: Placed) => Placed) => setLayout((l) => ({ ...l, placed: l.placed.map((p) => (p.uid === id ? change(p) : p)) }));

  const add = (item: FurnitureItem, centreX: number, centreY: number) => {
    const p = keepInRoom({ uid: uid(), itemId: item.id, x: centreX - item.widthCm / 2, y: centreY - item.depthCm / 2, rotation: 0 });
    commit((l) => ({ ...l, placed: [...l.placed, p] }));
    setSelected(p.uid);
    setPick(null);
  };

  /** Changes a piece around its centre (rotate, scale), then keeps it inside the plan. */
  const reshape = useCallback(
    (id: string, change: (p: Placed) => Placed) => {
      record();
      setLayout((l) => ({
        ...l,
        placed: l.placed.map((p) => {
          if (p.uid !== id) return p;
          const item = itemById(p.itemId)!;
          const before = footprint(p, item);
          const next = change(p);
          const after = footprint(next, item);
          const x = p.x + (before.w - after.w) / 2;
          const y = p.y + (before.h - after.h) / 2;
          return { ...next, x: Math.round(clamp(x, 0, Math.max(0, l.roomWidthCm - after.w))), y: Math.round(clamp(y, 0, Math.max(0, l.roomLengthCm - after.h))) };
        }),
      }));
    },
    [record, setLayout],
  );
  const rotate = (id: string) => reshape(id, (p) => ({ ...p, rotation: ((p.rotation + 90) % 360) as Placed["rotation"] }));
  const setScale = (id: string, s: number) => reshape(id, (p) => ({ ...p, scale: +clamp(s, SCALE_MIN, SCALE_MAX).toFixed(2) }));
  const mirror = (id: string) => {
    record();
    update(id, (p) => ({ ...p, mirror: !p.mirror }));
  };
  const duplicate = (id: string) => {
    const p = layout.placed.find((x) => x.uid === id);
    if (!p) return;
    const copy = keepInRoom({ ...p, uid: uid(), x: p.x + 20, y: p.y + 20 });
    commit((l) => ({ ...l, placed: [...l.placed, copy] }));
    setSelected(copy.uid);
  };
  const remove = (id: string) => {
    commit((l) => ({ ...l, placed: l.placed.filter((p) => p.uid !== id) }));
    setSelected(null);
  };

  // ---------- Walls, doors, windows, columns ----------
  const changeTool = (next: Tool) => {
    setTool(next);
    setDraft(null);
    setChainStart(null);
    setRoomStart(null);
    setCursor(null);
    setMessage(null);
    if (next !== "select") deselect();
  };
  const endChain = () => {
    setDraft(null);
    setChainStart(null);
  };
  const setWalls = (l: Layout, next: Wall[]): Layout => ({ ...l, walls: next });

  const addOpening = (kind: OpeningKind, at: Pt) => {
    const width = OPENING_WIDTH[kind];
    const spot = onWall(at, walls, width, 40);
    if (!spot) {
      setMessage(t.dropOnWall);
      return;
    }
    const o: Opening = { id: uid(), kind, width, ...spot };
    commit((l) => ({ ...l, openings: [...(l.openings ?? []), o] }));
    changeTool("select");
    setPick({ kind: "opening", id: o.id });
  };
  const addColumn = (round: boolean, at: Pt) => {
    const p = inPlan(snapGrid(at));
    const c: Column = { id: uid(), x: p.x, y: p.y, size: COLUMN_SIZE, ...(round && { round: true }) };
    commit((l) => ({ ...l, columns: [...(l.columns ?? []), c] }));
    changeTool("select");
    setPick({ kind: "column", id: c.id });
  };
  const placeTool = (k: Tool, at: Pt) => {
    if (isOpeningTool(k)) addOpening(k, at);
    else if (k === "column" || k === "roundColumn") addColumn(k === "roundColumn", at);
  };

  const editWall = (index: number, change: (w: Wall) => Wall) => commit((l) => editWallKeepingJoins(l, index, change));
  const setWallLength = (index: number, len: number) =>
    editWall(index, (w) => {
      const l0 = wallLength(w) || 1;
      const k = clamp(len, 10, 5000) / l0;
      return { ...w, x2: Math.round(w.x1 + (w.x2 - w.x1) * k), y2: Math.round(w.y1 + (w.y2 - w.y1) * k) };
    });
  const deleteWall = (index: number) => commit((l) => withoutWall(l, index));
  const editOpening = (id: string, change: (o: Opening) => Opening) => commit((l) => ({ ...l, openings: (l.openings ?? []).map((o) => (o.id === id ? change(o) : o)) }));
  const editShape = (id: string, change: (x: Shape2D) => Shape2D) => commit((l) => ({ ...l, shapes: (l.shapes ?? []).map((x) => (x.id === id ? change(x) : x)) }));
  const editColumn = (id: string, change: (c: Column) => Column) => commit((l) => ({ ...l, columns: (l.columns ?? []).map((c) => (c.id === id ? change(c) : c)) }));
  const deletePick = () => {
    if (!pick) return;
    if (pick.kind === "wall") deleteWall(pick.index);
    else if (pick.kind === "floor") commit((l) => ({ ...l, floors: floorsOf(l).filter((_, i) => i !== pick.index) }));
    else if (pick.kind === "opening") commit((l) => ({ ...l, openings: (l.openings ?? []).filter((o) => o.id !== pick.id) }));
    else if (pick.kind === "shape") commit((l) => ({ ...l, shapes: (l.shapes ?? []).filter((x) => x.id !== pick.id) }));
    else commit((l) => ({ ...l, columns: (l.columns ?? []).filter((c) => c.id !== pick.id) }));
    setPick(null);
  };

  // ---------- Pointer on the plan ----------
  const onCanvasDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const at = toCm(e.clientX, e.clientY);
    setExportOpen(false);
    if (tool === "select") return deselect();
    if (tool === "wall" || tool === "glass") {
      const p = inPlan(snapPoint(at, walls, { from: draft, straight: e.shiftKey, reach }));
      if (!draft) {
        setDraft(p);
        setChainStart(p);
        return;
      }
      if (dist(draft, p) < 10) return;
      const w: Wall = { x1: draft.x, y1: draft.y, x2: p.x, y2: p.y, thickness: tool === "glass" ? 6 : WALL_THICKNESS, ...(tool === "glass" && { glass: true }) };
      commit((l) => setWalls(l, [...wallsOf(l), w]));
      if (chainStart && dist(p, chainStart) < 1) endChain(); // closed the loop
      else setDraft(p);
      return;
    }
    if (tool === "text") {
      const shape = makeShape("text", inPlan(snapGrid(at)), at, uid(), t.textDefault)!;
      commit((l) => ({ ...l, shapes: [...(l.shapes ?? []), shape] }));
      setPick({ kind: "shape", id: shape.id });
      return;
    }
    if (tool === "room" || isShapeTool(tool)) {
      // drag tools: the room and the 2D shapes start where the pointer goes down (snapped to wall ends and the grid)
      setRoomStart(inPlan(snapPoint(at, walls, { reach })));
      setCursor(null);
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      return;
    }
    placeTool(tool, at);
  };

  const onCanvasMove = (e: React.PointerEvent) => {
    const at = toCm(e.clientX, e.clientY);
    const g = gesture.current;
    if (g) {
      if (!g.moved) {
        g.moved = true;
        record();
      }
      if (g.type === "item") update(g.uid, (p) => keepInRoom({ ...p, x: at.x - g.dx, y: at.y - g.dy }));
      else if (g.type === "column") setLayout((l) => ({ ...l, columns: (l.columns ?? []).map((c) => (c.id === g.id ? { ...c, ...inPlan(snapGrid({ x: at.x - g.dx, y: at.y - g.dy })) } : c)) }));
      else if (g.type === "opening") {
        const o = openings.find((x) => x.id === g.id);
        const spot = o && onWall(at, walls, o.width, 40);
        if (spot) setLayout((l) => ({ ...l, openings: (l.openings ?? []).map((x) => (x.id === g.id ? { ...x, ...spot } : x)) }));
      } else if (g.type === "wall") {
        const dx = Math.round((at.x - g.start.x) / GRID) * GRID;
        const dy = Math.round((at.y - g.start.y) / GRID) * GRID;
        const moved = moveWall(g.walls, g.index, g.links, dx, dy);
        setLayout((l) => ({ ...setWalls(l, moved), openings: refit(l.openings, moved, g.on) }));
      } else if (g.type === "shape") {
        const dx = Math.round((at.x - g.start.x) / GRID) * GRID;
        const dy = Math.round((at.y - g.start.y) / GRID) * GRID;
        setLayout((l) => ({ ...l, shapes: (l.shapes ?? []).map((x) => (x.id === g.id ? moveShape(g.from, dx, dy) : x)) }));
      } else if (g.type === "end") {
        const self = g.walls[g.index];
        const other = g.end === 1 ? { x: self.x2, y: self.y2 } : { x: self.x1, y: self.y1 };
        const p = inPlan(snapPoint(at, g.walls.filter((_, i) => i !== g.index), { from: other, straight: e.shiftKey, reach }));
        const moved = moveWallEnd(g.walls, g.index, g.end, g.links, p);
        setLayout((l) => ({ ...setWalls(l, moved), openings: refit(l.openings, moved, g.on) }));
      }
      return;
    }
    if (tool === "select") return;
    if (tool === "wall" || tool === "glass") setCursor(inPlan(snapPoint(at, walls, { from: draft, straight: e.shiftKey, reach })));
    else if (tool === "room") setCursor(inPlan(roomStart ? snapGrid(at) : snapPoint(at, walls, { reach })));
    else if (isShapeTool(tool)) {
      // lines, dimensions and half circles keep straight like walls; circles and rectangles follow the grid
      const straightish = tool === "line" || tool === "dim" || tool === "arc";
      setCursor(inPlan(roomStart && !straightish ? snapGrid(at) : snapPoint(at, walls, { from: straightish ? roomStart : null, straight: e.shiftKey, reach })));
    }
    else setCursor(at);
  };

  const onCanvasUp = () => {
    gesture.current = null;
    if (tool === "room" && roomStart && cursor) {
      const room = drawnRoom(roomStart, cursor, uid());
      if (room) commit((l) => ({ ...setWalls(l, [...wallsOf(l), ...room.walls]), floors: [...(l.floors ?? []), room.floor] }));
      setRoomStart(null);
    }
    if (isShapeTool(tool) && tool !== "text" && roomStart) {
      const shape = cursor && makeShape(tool, roomStart, cursor, uid(), t.textDefault);
      if (shape) {
        commit((l) => ({ ...l, shapes: [...(l.shapes ?? []), shape] }));
        setPick({ kind: "shape", id: shape.id });
      }
      setRoomStart(null);
    }
  };

  const onShapeDown = (e: React.PointerEvent, x: Shape2D) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    setSelected(null);
    setMenu(null);
    setPick({ kind: "shape", id: x.id });
    gesture.current = { type: "shape", id: x.id, start: toCm(e.clientX, e.clientY), from: x, moved: false };
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const onItemDown = (e: React.PointerEvent, p: Placed) => {
    e.stopPropagation();
    setSelected(p.uid);
    setPick(null);
    setMenu(null);
    if (e.button !== 0) return; // right-click opens the menu instead of dragging
    const at = toCm(e.clientX, e.clientY);
    gesture.current = { type: "item", uid: p.uid, dx: at.x - p.x, dy: at.y - p.y, moved: false };
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const onWallDown = (e: React.PointerEvent, index: number) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    setSelected(null);
    setPick({ kind: "wall", index });
    gesture.current = { type: "wall", index, start: toCm(e.clientX, e.clientY), walls, links: jointsOf(walls, index), on: attach(openings, walls), moved: false };
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const onEndDown = (e: React.PointerEvent, index: number, end: 1 | 2) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    gesture.current = { type: "end", index, end, walls, links: jointsAt(walls, index, end), on: attach(openings, walls), moved: false };
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const onOpeningDown = (e: React.PointerEvent, o: Opening) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    setSelected(null);
    setPick({ kind: "opening", id: o.id });
    gesture.current = { type: "opening", id: o.id, moved: false };
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const onColumnDown = (e: React.PointerEvent, c: Column) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    setSelected(null);
    setPick({ kind: "column", id: c.id });
    const at = toCm(e.clientX, e.clientY);
    gesture.current = { type: "column", id: c.id, dx: at.x - c.x, dy: at.y - c.y, moved: false };
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  // ---------- Drop from the side panel ----------
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setHoverDrop(false);
    const data = e.dataTransfer.getData("text/plain");
    const at = toCm(e.clientX, e.clientY);
    if (data.startsWith("tool:")) {
      const k = data.slice(5) as Tool;
      if (DROPPABLE.includes(k)) placeTool(k, at);
      return;
    }
    const item = itemById(data);
    if (item) add(item, at.x, at.y);
  };

  // ---------- Size, presets, clear ----------
  const setSize = (width: number, length: number) =>
    commit((l) => {
      const w = clamp(width || 100, 100, 5000);
      const h = clamp(length || 100, 100, 5000);
      // The starter room keeps its outer walls on the new size; anything drawn stays as drawn
      return isPlainRoom(l) ? { ...emptyRoom(w, h), placed: l.placed, columns: l.columns } : { ...l, roomWidthCm: w, roomLengthCm: h };
    });
  const loadPreset = (next: Layout) => {
    commit(() => next);
    deselect();
    changeTool("select");
  };
  const clearAll = () => {
    commit((l) => ({ roomWidthCm: l.roomWidthCm, roomLengthCm: l.roomLengthCm, placed: [], walls: [], doors: [], floors: [], openings: [], columns: [], shapes: [] }));
    deselect();
    endChain();
  };
  /** Turns the whole plan a quarter turn (portrait ↔ landscape). */
  const turnPlan = (cw: boolean) => {
    commit((l) => {
      const turned = rotateLayout(l, cw);
      return {
        ...turned,
        placed: l.placed.map((p) => {
          const item = itemById(p.itemId);
          if (!item) return p;
          const f = footprint(p, item);
          return rotatePlaced(p, { w: f.w, h: f.h }, l.roomWidthCm, l.roomLengthCm, cw);
        }),
      };
    });
    setMenu(null);
    endChain();
  };
  const portrait = L >= W;

  const save = () => (access.canEdit ? persist(layout, true) : setMessage(t.viewOnly));

  // ---------- Export / import ----------
  const exportJson = () => exportLayoutJson(layout, custom);
  const importJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      if (Array.isArray(json?.customItems) && !(await addCustomItems(json.customItems.filter(isCustomItem)))) setMessage(t.uploadServerFailed);
      const parsed = parseLayout(json);
      if (!parsed) throw new Error("bad layout");
      commit(() => parsed);
      deselect();
      setMessage(null);
    } catch {
      setMessage(t.importFailed);
    }
  };
  const exportPng = () => exportPlanPng({ W, L, floors, placedItems, walls, doors: layout.doors ?? [], openings, columns, shapes, shadow });

  // ---------- Keyboard ----------
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const typing = ["INPUT", "SELECT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName);
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (mod && k === "s") {
      e.preventDefault();
      return save();
    }
    if (typing) return;
    if (mod && k === "z") {
      e.preventDefault();
      return e.shiftKey ? redo() : undo();
    }
    if (mod && k === "y") {
      e.preventDefault();
      return redo();
    }
    if (mod || uploading) return;
    if (e.key === "Escape") {
      setMenu(null);
      if (draft) endChain();
      else if (roomStart) setRoomStart(null);
      else if (tool !== "select") changeTool("select");
      else deselect();
      return;
    }
    if (k === "v") return changeTool("select");
    if (k === "b") return changeTool("wall");
    if (k === "f") return changeTool("room");
    if (selected) {
      if (k === "r") rotate(selected);
      else if (k === "m") mirror(selected);
      else if (e.key === "Delete" || e.key === "Backspace") remove(selected);
    } else if (pick && (e.key === "Delete" || e.key === "Backspace")) deletePick();
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const sel = placedItems.find(({ p }) => p.uid === selected) ?? null;
  const menuOf = menu ? placedItems.find(({ p }) => p.uid === menu.uid) ?? null : null;
  const name = (item: FurnitureItem) => (lang === "ar" ? item.nameAr : item.nameEn);
  /** Removes an uploaded piece from the library and from the plan. */
  const dropUpload = async (id: string) => {
    if (!(await removeCustomItem(id))) return setMessage(t.uploadServerFailed);
    commit((l) => ({ ...l, placed: l.placed.filter((p) => p.itemId !== id) }));
    setSelected(null);
  };

  const pickedWall = pick?.kind === "wall" ? walls[pick.index] ?? null : null;
  const pickedOpening = pick?.kind === "opening" ? openings.find((o) => o.id === pick.id) ?? null : null;
  const pickedColumn = pick?.kind === "column" ? columns.find((c) => c.id === pick.id) ?? null : null;
  const selecting = tool === "select";
  const ghostSpot = isOpeningTool(tool) && cursor ? onWall(cursor, walls, OPENING_WIDTH[tool], 40) : null;
  const hint = toolHint(tool, t);
  const shapes = layout.shapes ?? [];
  const pickedShape = pick?.kind === "shape" ? shapes.find((x) => x.id === pick.id) ?? null : null;
  const handle = 7 / zoom;

  return (
    <div className="plan">
      <TopBar
        t={t}
        save={save}
        savedFlash={savedFlash}
        undo={undo}
        redo={redo}
        canUndo={canUndo}
        canRedo={canRedo}
        clearAll={clearAll}
        fileRef={fileRef}
        importJson={importJson}
        exportOpen={exportOpen}
        setExportOpen={setExportOpen}
        exportPng={exportPng}
        exportJson={exportJson}
        panel={panel}
        setPanel={setPanel}
        changeTool={changeTool}
      />

      {panel === "catalog" ? (
        <div className="plan-catalog">
          <Catalog lang={lang} t={t} shadow={shadow} setShadow={setShadow} onUpload={access.uploads && access.canEdit ? () => setUploading(true) : undefined} />
        </div>
      ) : (
        <>
          {/* ---------- Left: drawing tools or the furniture library ---------- */}
          <aside className="plan-side library">
            {panel === "draw" ? (
              <>
                <div className="library-head">
                  <h3>{t.drawPlan}</h3>
                </div>
                <DrawPanel t={t} tool={tool} setTool={changeTool} />
              </>
            ) : (
              <FurnitureLibrary
                t={t}
                name={name}
                custom={custom}
                placedItems={placedItems}
                query={query}
                setQuery={setQuery}
                category={category}
                setCategory={setCategory}
                canUpload={access.uploads && access.canEdit}
                onUpload={() => setUploading(true)}
                add={add}
                W={W}
                L={L}
                dropUpload={dropUpload}
              />
            )}
          </aside>

          {/* ---------- The plan ---------- */}
          <div className="plan-main">
            <PlanToolbar
              t={t}
              loadPreset={loadPreset}
              W={W}
              L={L}
              setSize={setSize}
              zoom={zoom}
              setZoom={setZoom}
              showClearance={showClearance}
              setShowClearance={setShowClearance}
              shadow={shadow}
              setShadow={setShadow}
            />
            <p className="tool-hint">{hint}</p>
            {loaded && !access.canEdit && <p className="view-only">{t.viewOnly}</p>}

            <PlanCanvas
              {...{ svgRef, gesture, layout, W, L, zoom, floors, walls, openings, columns, shapes, placedItems, conflicts, shadow, showClearance, selecting, selected, pick, pickedWall, pickedShape }}
              {...{ tool, cursor, draft, roomStart, ghostSpot, handle, hoverDrop, setHoverDrop, onDrop, onCanvasDown, onCanvasMove, onCanvasUp, setCursor, endChain, setSelected, setMenu, setPick }}
              {...{ onItemDown, onWallDown, onEndDown, onOpeningDown, onColumnDown, onShapeDown }}
            />

            <PlanOrientation t={t} portrait={portrait} turnPlan={turnPlan} W={W} L={L} />

            {menu && menuOf && <ContextMenu t={t} menu={menu} menuOf={menuOf} setMenu={setMenu} name={name} setScale={setScale} mirror={mirror} duplicate={duplicate} rotate={rotate} remove={remove} />}

            <PlanStatus t={t} count={layout.placed.length} usedM2={usedM2} W={W} L={L} overlaps={conflicts.size} />
            {message && <p className="danger small">{message}</p>}
          </div>

          <Inspector
            {...{ t, pick, pickedWall, pickedOpening, pickedColumn, pickedShape, floors, sel, shadow, name }}
            {...{ setWallLength, editWall, editOpening, editColumn, editShape, deletePick, commit, rotate, duplicate, remove }}
          />
        </>
      )}

      {uploading && <UploadDialog t={t} onClose={() => setUploading(false)} onAdded={() => (setCategory("all"), setQuery(""))} />}
    </div>
  );
}
