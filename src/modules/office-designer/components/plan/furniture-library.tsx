import { useMemo } from "react";
import { ITEMS } from "@/modules/office-designer/data/items";
import { CATEGORIES, type Category, type FurnitureItem } from "@/modules/office-designer/data/types";
import { useDesignerText } from "../i18n";
import { TopViewIcon } from "../top-view-icon";
import type { PlacedItem } from "./layout-model";

/** The furniture library on the left: search, categories with how many are in the plan, drag or click to add. */
export function FurnitureLibrary({
  name,
  custom,
  placedItems,
  query,
  setQuery,
  category,
  setCategory,
  canUpload,
  onUpload,
  add,
  W,
  L,
  dropUpload,
}: {
  name: (item: FurnitureItem) => string;
  custom: FurnitureItem[];
  placedItems: PlacedItem[];
  query: string;
  setQuery: (q: string) => void;
  category: Category | "all";
  setCategory: (c: Category | "all") => void;
  canUpload: boolean;
  onUpload: () => void;
  add: (item: FurnitureItem, centreX: number, centreY: number) => void;
  W: number;
  L: number;
  dropUpload: (id: string) => void;
}) {
  const { t } = useDesignerText();
  /** How many of each piece, and of each category, are in the plan. */
  const placedCount = useMemo(() => {
    const byItem = new Map<string, number>();
    const byCategory = new Map<string, number>();
    for (const { item } of placedItems) {
      byItem.set(item.id, (byItem.get(item.id) ?? 0) + 1);
      byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + 1);
    }
    return { byItem, byCategory };
  }, [placedItems]);
  const library = useMemo(() => {
    const q = query.trim().toLowerCase();
    // Uploaded pieces first, so a fresh upload is right there
    return [...custom, ...ITEMS].filter((i) => category === "all" || i.category === category).filter(
      (i) => !q || i.nameEn.toLowerCase().includes(q) || i.nameAr.includes(q) || i.tags.some((tag) => tag.toLowerCase().includes(q)),
    );
  }, [custom, query, category]);

  return (
    <>
          <div className="library-head">
            <h3>{t.furniturePlan}</h3>
          </div>
          {canUpload && (
            <button type="button" className="btn btn-primary btn-small upload-open" onClick={onUpload}>
              + {t.upload}
            </button>
          )}
          <input className="input lib-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.search} aria-label={t.search} />
          <div className="chips chips-small" role="group">
            {(["all", ...CATEGORIES] as const).map((c) => (
              <button key={c} type="button" className={`chip${category === c ? " chip-on" : ""}`} aria-pressed={category === c} onClick={() => setCategory(c)}>
                {c === "all" ? t.all : t.categories[c]}
                {/* how many of this category are in the plan */}
                {(c === "all" ? placedItems.length : placedCount.byCategory.get(c) ?? 0) > 0 && (
                  <span className="chip-count">{c === "all" ? placedItems.length : placedCount.byCategory.get(c)}</span>
                )}
              </button>
            ))}
          </div>
          <p className="muted small">{t.dragHint}</p>
          <ul className="library-grid">
            {library.map((item) => (
              <li
                key={item.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", item.id);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => add(item, W / 2, L / 2)}
                className="library-item"
                title={name(item)}
              >
                <TopViewIcon item={item} size={64} shadow={false} />
                <span className="library-name">{name(item)}</span>
                <span className="muted tiny" dir="ltr">
                  {item.widthCm}×{item.depthCm}
                </span>
                {placedCount.byItem.has(item.id) && (
                  <span className="placed-count" title={`${placedCount.byItem.get(item.id)} ${t.inPlan}`} dir="ltr">
                    ×{placedCount.byItem.get(item.id)}
                  </span>
                )}
                {item.id.startsWith("USR-") && (
                  <>
                    <span className="upload-badge">{t.uploaded}</span>
                    <button type="button" className="upload-remove" title={t.removeUpload} aria-label={t.removeUpload} onClick={(e) => (e.stopPropagation(), dropUpload(item.id))}>
                      ×
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
    </>
  );
}
