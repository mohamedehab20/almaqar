/** Saving the plan as a picture (PNG) or as a file to open again (JSON). */
import { withInlineImages } from "@/modules/office-designer/data/custom";
import { itemPicture } from "@/modules/office-designer/data/raster";
import type { Column, Door, FloorZone, Layout, Opening, Shape2D, Wall } from "@/modules/office-designer/data/types";
import { drawColumn, drawOpening } from "./geometry";
import { footprint, sized, type PlacedItem } from "./layout-model";
import { drawShape } from "./shapes";

function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous"; // uploaded images come from Storage; keeps the PNG export canvas readable
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

const FLOOR_COLOR: Record<FloorZone["kind"], string> = { tile: "#efeeec", wet: "#f4f4f2", wood: "#e2cfb2", deck: "#e8e5df" };

/** The plan as JSON. Uploaded pieces used in the plan travel inside it, so the file opens in another browser too. */
export async function exportLayoutJson(layout: Layout, custom: Parameters<typeof withInlineImages>[0]) {
  const used = new Set(layout.placed.map((p) => p.itemId));
  const customItems = await withInlineImages(custom.filter((i) => used.has(i.id)));
  download("my-company-layout.json", new Blob([JSON.stringify({ ...layout, ...(customItems.length && { customItems }) }, null, 2)], { type: "application/json" }));
}

/** The plan as a PNG at 2 px per cm, drawn the way the screen shows it. */
export async function exportPlanPng({ W, L, floors, placedItems, walls, doors, openings, columns, shapes, shadow }: {
  W: number;
  L: number;
  floors: FloorZone[];
  placedItems: PlacedItem[];
  walls: Wall[];
  doors: Door[];
  openings: Opening[];
  columns: Column[];
  shapes: Shape2D[];
  shadow: boolean;
}) {
  const scale = 2; // px per cm in the image
  const pad = 30;
  const canvas = document.createElement("canvas");
  canvas.width = (W + pad * 2) * scale;
  canvas.height = (L + pad * 2) * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(scale, scale);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W + pad * 2, L + pad * 2);
  ctx.translate(pad, pad);
  for (const f of floors) {
    ctx.fillStyle = FLOOR_COLOR[f.kind];
    ctx.fillRect(f.x, f.y, f.w, f.h);
    const step = f.kind === "wet" ? 30 : f.kind === "deck" ? 15 : 60;
    ctx.strokeStyle = "rgba(0,0,0,0.06)";
    ctx.lineWidth = 0.8;
    for (let x = f.x + step; x < f.x + f.w; x += step) if (f.kind !== "deck") ctx.strokeRect(x, f.y, 0, f.h);
    for (let y = f.y + step; y < f.y + f.h; y += step) ctx.strokeRect(f.x, y, f.w, 0);
  }
  for (const { p, item } of placedItems) {
    const f = footprint(p, item);
    const img = await loadImage(itemPicture(item)).catch(() => null);
    ctx.save();
    ctx.translate(f.x + f.w / 2, f.y + f.h / 2);
    ctx.rotate((p.rotation * Math.PI) / 180);
    if (p.mirror) ctx.scale(-1, 1);
    if (shadow) {
      ctx.shadowColor = "rgba(0,0,0,0.22)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
    }
    const { w, d } = sized(p, item);
    if (img) ctx.drawImage(img, -w / 2, -d / 2, w, d);
    ctx.restore();
  }
  for (const w of walls) {
    ctx.strokeStyle = w.glass ? "#9fb7c8" : "#1b1b1b";
    ctx.lineWidth = w.thickness;
    ctx.lineCap = "square";
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(w.x1, w.y1);
    ctx.lineTo(w.x2, w.y2);
    ctx.stroke();
  }
  for (const d of doors) {
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate((d.rotation * Math.PI) / 180);
    ctx.strokeStyle = "#555";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, d.width);
    ctx.arc(0, 0, d.width, Math.PI / 2, 0, true);
    ctx.stroke();
    ctx.restore();
  }
  openings.forEach((o) => drawOpening(ctx, o));
  columns.forEach((c) => drawColumn(ctx, c));
  shapes.forEach((x) => drawShape(ctx, x));
  canvas.toBlob((blob) => blob && download("my-company-plan.png", blob), "image/png");
}
