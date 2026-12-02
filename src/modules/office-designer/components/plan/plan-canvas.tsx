import type { DragEvent, PointerEvent as ReactPointerEvent, RefObject } from "react";
import { itemPicture } from "@/modules/office-designer/data/raster";
import type { Column, FloorZone, Layout, Opening, Placed, Shape2D, Wall } from "@/modules/office-designer/data/types";
import type { Tool } from "./draw-panel";
import { COLUMN_SIZE, OPENING_WIDTH, WALL_THICKNESS, onWall, openingTransform, type Pt } from "./geometry";
import { MARGIN, footprint, isOpeningTool, isShapeTool, sized, snapGrid, type Gesture, type Pick, type PlacedItem } from "./layout-model";
import { FLOOR_FILL, LengthLabel, OpeningSymbol, PlanPatterns } from "./plan-svg";
import { ShapePreview, ShapeView } from "./shapes";

type Down<T> = (e: ReactPointerEvent, target: T) => void;

/** The plan itself: floors, furniture, walls, doors and windows, columns, 2D shapes, and the previews while drawing. */
export function PlanCanvas(props: {
  svgRef: RefObject<SVGSVGElement | null>;
  gesture: RefObject<Gesture | null>;
  layout: Layout;
  W: number;
  L: number;
  zoom: number;
  floors: FloorZone[];
  walls: Wall[];
  openings: Opening[];
  columns: Column[];
  shapes: Shape2D[];
  placedItems: PlacedItem[];
  conflicts: Set<string>;
  shadow: boolean;
  showClearance: boolean;
  selecting: boolean;
  selected: string | null;
  pick: Pick;
  pickedWall: Wall | null;
  pickedShape: Shape2D | null;
  tool: Tool;
  cursor: Pt | null;
  draft: Pt | null;
  roomStart: Pt | null;
  ghostSpot: ReturnType<typeof onWall>;
  handle: number;
  hoverDrop: boolean;
  setHoverDrop: (v: boolean) => void;
  onDrop: (e: DragEvent) => void;
  onCanvasDown: (e: ReactPointerEvent) => void;
  onCanvasMove: (e: ReactPointerEvent) => void;
  onCanvasUp: () => void;
  setCursor: (p: Pt | null) => void;
  endChain: () => void;
  setSelected: (uid: string | null) => void;
  setMenu: (menu: { uid: string; x: number; y: number } | null) => void;
  setPick: (pick: Pick) => void;
  onItemDown: Down<Placed>;
  onWallDown: Down<number>;
  onEndDown: (e: ReactPointerEvent, index: number, end: 1 | 2) => void;
  onOpeningDown: Down<Opening>;
  onColumnDown: Down<Column>;
  onShapeDown: Down<Shape2D>;
}) {
  const { svgRef, gesture, layout, W, L, zoom, floors, walls, openings, columns, shapes, placedItems, conflicts, shadow, showClearance, selecting, selected, pick, pickedWall, pickedShape } = props;
  const { tool, cursor, draft, roomStart, ghostSpot, handle, hoverDrop, setHoverDrop, onDrop, onCanvasDown, onCanvasMove, onCanvasUp, setCursor, endChain, setSelected, setMenu, setPick } = props;
  const { onItemDown, onWallDown, onEndDown, onOpeningDown, onColumnDown, onShapeDown } = props;
  return (
    <div
      className={`canvas-wrap${hoverDrop ? " canvas-drop" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        if (!hoverDrop) setHoverDrop(true);
      }}
      onDragLeave={() => setHoverDrop(false)}
      onDrop={onDrop}
    >
      <svg
        ref={svgRef}
        className={`canvas${selecting ? "" : " drawing"}`}
        width={(W + MARGIN * 2) * zoom}
        height={(L + MARGIN * 2) * zoom}
        viewBox={`${-MARGIN} ${-MARGIN} ${W + MARGIN * 2} ${L + MARGIN * 2}`}
        onPointerDown={onCanvasDown}
        onPointerMove={onCanvasMove}
        onPointerUp={onCanvasUp}
        onPointerLeave={() => !gesture.current && setCursor(null)}
        onDoubleClick={endChain}
        onContextMenu={(e) => (e.preventDefault(), draft && endChain())}
      >
        <PlanPatterns />

        {/* Drawing area grid, then floor finishes */}
        <rect x={0} y={0} width={W} height={L} fill="url(#grid)" stroke="#d9d6d0" strokeDasharray="6 6" strokeWidth={1} />
        {floors.map((f, i) => (
          <rect
            key={i}
            x={f.x}
            y={f.y}
            width={f.w}
            height={f.h}
            fill={FLOOR_FILL[f.kind]}
            pointerEvents={selecting ? undefined : "none"}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              setSelected(null);
              setMenu(null);
              setPick({ kind: "floor", index: i });
            }}
          />
        ))}

        {/* Shadows: their own layer under every item */}
        {shadow &&
          placedItems
            .filter(({ item }) => item.subcategory !== "rug")
            .map(({ p, item }) => {
              const f = footprint(p, item);
              return <rect key={`s-${p.uid}`} x={f.x + 1.5} y={f.y + 4} width={f.w} height={f.h} rx={Math.min(f.w, f.h) * 0.18} fill="#000" opacity={0.16} filter="url(#soft-shadow)" pointerEvents="none" />;
            })}

        {/* Rugs first, then furniture, then things on surfaces */}
        {[...placedItems]
          .sort((a, b) => Number(b.item.subcategory === "rug") - Number(a.item.subcategory === "rug") || Number(a.item.category === "tech") - Number(b.item.category === "tech"))
          .map(({ p, item }) => {
            const f = footprint(p, item);
            const bad = conflicts.has(p.uid);
            const { w, d } = sized(p, item);
            return (
              <g
                key={p.uid}
                className="placed"
                pointerEvents={selecting ? undefined : "none"}
                onPointerDown={(e) => onItemDown(e, p)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setSelected(p.uid);
                  setPick(null);
                  setMenu({ uid: p.uid, x: e.clientX, y: e.clientY });
                }}
              >
                <g transform={`translate(${f.x + f.w / 2} ${f.y + f.h / 2}) rotate(${p.rotation})${p.mirror ? " scale(-1 1)" : ""}`}>
                  <image href={itemPicture(item)} x={-w / 2} y={-d / 2} width={w} height={d} preserveAspectRatio="none" />
                </g>
                {showClearance && item.clearanceCm > 0 && (
                  <rect
                    x={f.x - item.clearanceCm}
                    y={f.y - item.clearanceCm}
                    width={f.w + item.clearanceCm * 2}
                    height={f.h + item.clearanceCm * 2}
                    fill={bad ? "rgba(220,38,38,0.05)" : "none"}
                    stroke={bad ? "#dc2626" : "#9aa3ad"}
                    strokeWidth={1}
                    strokeDasharray="6 5"
                    pointerEvents="none"
                  />
                )}
                {bad && <rect x={f.x} y={f.y} width={f.w} height={f.h} fill="rgba(220,38,38,0.16)" stroke="#dc2626" strokeWidth={1.5} pointerEvents="none" />}
                {p.uid === selected && <rect x={f.x - 3} y={f.y - 3} width={f.w + 6} height={f.h + 6} fill="none" stroke="#2563eb" strokeWidth={2} pointerEvents="none" />}
              </g>
            );
          })}

        {/* Walls on top of the furniture; in Select they can be clicked and dragged */}
        {walls.map((w, i) => (
          <g key={`w${i}`}>
            <line x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} stroke={w.glass ? "#9fb7c8" : "#1b1b1b"} strokeWidth={w.thickness} strokeLinecap="square" pointerEvents="none" />
            {selecting && (
              <line x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} stroke="transparent" strokeWidth={Math.max(w.thickness, 8 / zoom)} className="wall-hit" onPointerDown={(e) => onWallDown(e, i)} />
            )}
          </g>
        ))}
        {(layout.doors ?? []).map((d, i) => (
          <g key={`d${i}`} transform={`translate(${d.x} ${d.y}) rotate(${d.rotation})`} pointerEvents="none">
            <line x1={0} y1={0} x2={0} y2={d.width} stroke="#4b4b4b" strokeWidth={1.6} />
            <path d={`M ${d.width} 0 A ${d.width} ${d.width} 0 0 1 0 ${d.width}`} fill="none" stroke="#8a8a8a" strokeWidth={1} strokeDasharray="4 3" />
          </g>
        ))}

        {/* Doors and windows cut into their walls */}
        {openings.map((o) => (
          <g key={o.id} transform={openingTransform(o)} className="opening" pointerEvents={selecting ? undefined : "none"} onPointerDown={(e) => onOpeningDown(e, o)}>
            <OpeningSymbol o={o} />
            {pick?.kind === "opening" && pick.id === o.id && (
              <rect x={-o.width / 2 - 3} y={-o.thickness / 2 - 3} width={o.width + 6} height={o.thickness + 6} fill="none" stroke="#2563eb" strokeWidth={2} />
            )}
          </g>
        ))}
        {columns.map((c) => {
          const on = pick?.kind === "column" && pick.id === c.id;
          const common = { fill: "#2a2a2a", stroke: on ? "#2563eb" : "none", strokeWidth: 3, className: "column", pointerEvents: selecting ? undefined : "none", onPointerDown: (e: React.PointerEvent) => onColumnDown(e, c) } as const;
          return c.round ? <circle key={c.id} cx={c.x} cy={c.y} r={c.size / 2} {...common} /> : <rect key={c.id} x={c.x - c.size / 2} y={c.y - c.size / 2} width={c.size} height={c.size} {...common} />;
        })}

        {/* 2D drawing: half circles, circles, lines, rectangles, text, dimensions */}
        {shapes.map((x) => (
          <ShapeView key={x.id} s={x} selected={pickedShape?.id === x.id} zoom={zoom} onDown={selecting ? (e) => onShapeDown(e, x) : undefined} />
        ))}

        {pick?.kind === "floor" && floors[pick.index] && (
          <rect
            x={floors[pick.index].x}
            y={floors[pick.index].y}
            width={floors[pick.index].w}
            height={floors[pick.index].h}
            fill="rgba(37,99,235,0.08)"
            stroke="#2563eb"
            strokeWidth={2 / zoom}
            strokeDasharray={`${8 / zoom} ${5 / zoom}`}
            pointerEvents="none"
          />
        )}

        {/* The selected wall: its length and handles on both ends */}
        {pickedWall && pick?.kind === "wall" && (
          <g>
            <line x1={pickedWall.x1} y1={pickedWall.y1} x2={pickedWall.x2} y2={pickedWall.y2} stroke="#2563eb" strokeOpacity={0.35} strokeWidth={pickedWall.thickness + 6} pointerEvents="none" />
            <LengthLabel a={{ x: pickedWall.x1, y: pickedWall.y1 }} b={{ x: pickedWall.x2, y: pickedWall.y2 }} zoom={zoom} side={-1} />
            {([1, 2] as const).map((end) => (
              <circle
                key={end}
                cx={end === 1 ? pickedWall.x1 : pickedWall.x2}
                cy={end === 1 ? pickedWall.y1 : pickedWall.y2}
                r={handle}
                fill="#fff"
                stroke="#2563eb"
                strokeWidth={2 / zoom}
                className="wall-handle"
                onPointerDown={(e) => onEndDown(e, pick.index, end)}
              />
            ))}
          </g>
        )}

        {/* Previews while drawing */}
        {(tool === "wall" || tool === "glass") && cursor && (
          <g pointerEvents="none">
            {draft && (
              <>
                <line x1={draft.x} y1={draft.y} x2={cursor.x} y2={cursor.y} stroke={tool === "glass" ? "#9fb7c8" : "#1b1b1b"} strokeOpacity={0.55} strokeWidth={tool === "glass" ? 6 : WALL_THICKNESS} strokeLinecap="square" />
                <LengthLabel a={draft} b={cursor} zoom={zoom} side={-1} />
              </>
            )}
            <circle cx={cursor.x} cy={cursor.y} r={handle * 0.7} fill="#2563eb" />
          </g>
        )}
        {tool === "room" && roomStart && cursor && (
          <g pointerEvents="none">
            <rect
              x={Math.min(roomStart.x, cursor.x)}
              y={Math.min(roomStart.y, cursor.y)}
              width={Math.abs(cursor.x - roomStart.x)}
              height={Math.abs(cursor.y - roomStart.y)}
              fill="rgba(226,207,178,0.5)"
              stroke="#1b1b1b"
              strokeOpacity={0.6}
              strokeWidth={WALL_THICKNESS}
            />
            <LengthLabel a={{ x: Math.min(roomStart.x, cursor.x), y: Math.min(roomStart.y, cursor.y) }} b={{ x: Math.max(roomStart.x, cursor.x), y: Math.min(roomStart.y, cursor.y) }} zoom={zoom} side={-1} />
            <LengthLabel a={{ x: Math.min(roomStart.x, cursor.x), y: Math.max(roomStart.y, cursor.y) }} b={{ x: Math.min(roomStart.x, cursor.x), y: Math.min(roomStart.y, cursor.y) }} zoom={zoom} side={-1} />
          </g>
        )}
        {isOpeningTool(tool) && ghostSpot && (
          <g transform={openingTransform({ id: "ghost", kind: tool, width: OPENING_WIDTH[tool], ...ghostSpot })} opacity={0.6} pointerEvents="none">
            <OpeningSymbol o={{ id: "ghost", kind: tool, width: OPENING_WIDTH[tool], ...ghostSpot }} />
          </g>
        )}
        {(tool === "column" || tool === "roundColumn") && cursor && (
          <g opacity={0.5} pointerEvents="none">
            {tool === "roundColumn" ? (
              <circle cx={snapGrid(cursor).x} cy={snapGrid(cursor).y} r={COLUMN_SIZE / 2} fill="#2a2a2a" />
            ) : (
              <rect x={snapGrid(cursor).x - COLUMN_SIZE / 2} y={snapGrid(cursor).y - COLUMN_SIZE / 2} width={COLUMN_SIZE} height={COLUMN_SIZE} fill="#2a2a2a" />
            )}
          </g>
        )}

        {isShapeTool(tool) && roomStart && cursor && <ShapePreview kind={tool} a={roomStart} b={cursor} zoom={zoom} />}

        <text x={W / 2} y={-18} textAnchor="middle" className="dim">
          {(W / 100).toFixed(2)} m
        </text>
        <text x={-20} y={L / 2} textAnchor="middle" className="dim" transform={`rotate(-90 ${-20} ${L / 2})`}>
          {(L / 100).toFixed(2)} m
        </text>
      </svg>
    </div>
  );
}
