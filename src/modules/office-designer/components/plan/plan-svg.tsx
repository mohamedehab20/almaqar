/** Small SVG pieces of the plan: length labels, door and window symbols, the floor patterns. */
import type { FloorZone, Opening } from "@/modules/office-designer/data/types";
import { dist, openingShapes, type Pt } from "./geometry";

export const FLOOR_FILL: Record<FloorZone["kind"], string> = { tile: "url(#floor-tile)", wet: "url(#floor-wet)", wood: "url(#floor-wood)", deck: "url(#floor-deck)" };

/** Text along a wall (or a line being drawn): its length in cm, kept upright. */
export function LengthLabel({ a, b, zoom, side = 1 }: { a: Pt; b: Pt; zoom: number; side?: number }) {
  const len = dist(a, b);
  if (len < 1) return null;
  let angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  if (angle > 90 || angle <= -90) angle += 180;
  const off = (16 / zoom) * side;
  const nx = (-(b.y - a.y) / len) * off;
  const ny = ((b.x - a.x) / len) * off;
  const x = (a.x + b.x) / 2 + nx;
  const y = (a.y + b.y) / 2 + ny;
  return (
    <text x={x} y={y} transform={`rotate(${angle} ${x} ${y})`} textAnchor="middle" dominantBaseline="middle" className="len-label" style={{ fontSize: 12 / zoom, strokeWidth: 4 / zoom }}>
      {Math.round(len)} cm
    </text>
  );
}

export function OpeningSymbol({ o }: { o: Opening }) {
  return (
    <>
      {openingShapes(o.kind, o.width, o.thickness).map((s, i) => (
        <path key={i} d={s.d} fill={s.fill ?? "none"} stroke={s.stroke} strokeWidth={s.width} strokeDasharray={s.dash} />
      ))}
    </>
  );
}

/** The grid, the floor finishes and the soft shadow the plan draws with. */
export function PlanPatterns() {
  return (
        <defs>
          <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <rect width="50" height="50" fill="#fbfbfa" />
            <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#e6e4e0" strokeWidth="0.8" />
          </pattern>
          <pattern id="floor-tile" width="60" height="60" patternUnits="userSpaceOnUse">
            <rect width="60" height="60" fill="#efeeec" />
            <path d="M 60 0 L 0 0 0 60" fill="none" stroke="#dcdad6" strokeWidth="0.8" />
          </pattern>
          <pattern id="floor-wet" width="30" height="30" patternUnits="userSpaceOnUse">
            <rect width="30" height="30" fill="#f5f5f3" />
            <path d="M 30 0 L 0 0 0 30" fill="none" stroke="#dedcd8" strokeWidth="0.7" />
          </pattern>
          <pattern id="floor-wood" width="120" height="18" patternUnits="userSpaceOnUse">
            <rect width="120" height="18" fill="#e2cfb2" />
            <path d="M 0 18 H 120 M 70 0 V 18" stroke="#cdb795" strokeWidth="0.8" />
          </pattern>
          <pattern id="floor-deck" width="200" height="14" patternUnits="userSpaceOnUse">
            <rect width="200" height="14" fill="#e9e6e0" />
            <path d="M 0 14 H 200" stroke="#d6d2ca" strokeWidth="1" />
          </pattern>
          <filter id="soft-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
  );
}
