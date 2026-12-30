import { checkClearances } from '../../engine/clearance.mjs';
import { calculatePlacement } from './realPlacement';
import { buildPlacementResultFromStones } from './placementMetrics';
import type {
  LayoutModeId,
  PlacedStone,
  PlacementResult,
  PlacementSettings,
  Point2D,
  ShapePreset,
  StoneSizeSpec,
} from '../types/studio';

export interface StudioRegionLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  /** Şekil sınırlayıcı kutusuna göre göreceli dikdörtgen bölge (0–100%) */
  boundsPct: { x0: number; y0: number; x1: number; y1: number };
  layoutMode: LayoutModeId;
  selectedSizeIds: string[];
  sizeRatios?: Record<string, number>;
}

/** Sutherland-Hodgman ile kapalı çokgeni eksen hizalı dikdörtgene kırpar. */
export function clipPolygonToRect(
  ring: Point2D[],
  rect: { minX: number; minY: number; maxX: number; maxY: number },
): Point2D[] {
  if (ring.length < 3) return [];
  const clipEdge = (
    pts: Point2D[],
    inside: (p: Point2D) => boolean,
    intersect: (a: Point2D, b: Point2D) => Point2D,
  ): Point2D[] => {
    const out: Point2D[] = [];
    for (let i = 0; i < pts.length; i++) {
      const curr = pts[i];
      const prev = pts[(i + pts.length - 1) % pts.length];
      const currIn = inside(curr);
      const prevIn = inside(prev);
      if (currIn) {
        if (!prevIn) out.push(intersect(prev, curr));
        out.push(curr);
      } else if (prevIn) {
        out.push(intersect(prev, curr));
      }
    }
    return out;
  };

  let out = clipEdge(
    ring,
    (p) => p.x >= rect.minX,
    (a, b) => ({ x: rect.minX, y: a.y + ((b.y - a.y) * (rect.minX - a.x)) / (b.x - a.x || 1e-9) }),
  );
  out = clipEdge(
    out,
    (p) => p.x <= rect.maxX,
    (a, b) => ({ x: rect.maxX, y: a.y + ((b.y - a.y) * (rect.maxX - a.x)) / (b.x - a.x || 1e-9) }),
  );
  out = clipEdge(
    out,
    (p) => p.y >= rect.minY,
    (a, b) => ({ x: a.x + ((b.x - a.x) * (rect.minY - a.y)) / (b.y - a.y || 1e-9), y: rect.minY }),
  );
  out = clipEdge(
    out,
    (p) => p.y <= rect.maxY,
    (a, b) => ({ x: a.x + ((b.x - a.x) * (rect.maxY - a.y)) / (b.y - a.y || 1e-9), y: rect.maxY }),
  );
  return out;
}

export function getShapeBounds(shape: ShapePreset): { minX: number; minY: number; maxX: number; maxY: number } {
  const xs = shape.outer.map((p) => p.x);
  const ys = shape.outer.map((p) => p.y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

export function regionToWorldRect(
  shape: ShapePreset,
  boundsPct: StudioRegionLayer['boundsPct'],
): { minX: number; minY: number; maxX: number; maxY: number } {
  const b = getShapeBounds(shape);
  const w = Math.max(1, b.maxX - b.minX);
  const h = Math.max(1, b.maxY - b.minY);
  const x0 = Math.min(boundsPct.x0, boundsPct.x1) / 100;
  const x1 = Math.max(boundsPct.x0, boundsPct.x1) / 100;
  const y0 = Math.min(boundsPct.y0, boundsPct.y1) / 100;
  const y1 = Math.max(boundsPct.y0, boundsPct.y1) / 100;
  return {
    minX: b.minX + w * x0,
    maxX: b.minX + w * x1,
    minY: b.minY + h * y0,
    maxY: b.minY + h * y1,
  };
}

export function buildRegionShape(shape: ShapePreset, region: StudioRegionLayer): ShapePreset | null {
  const rect = regionToWorldRect(shape, region.boundsPct);
  const clippedOuter = clipPolygonToRect(shape.outer, rect);
  if (clippedOuter.length < 3) return null;
  const clippedHoles = shape.holes
    .map((h) => clipPolygonToRect(h, rect))
    .filter((h) => h.length >= 3);
  return {
    ...shape,
    id: `${shape.id}:${region.id}`,
    name: `${shape.name} · ${region.name}`,
    outer: clippedOuter,
    holes: clippedHoles,
    hasHoles: clippedHoles.length > 0,
    extraComponents: undefined,
    widthMm: Number((rect.maxX - rect.minX).toFixed(1)),
    heightMm: Number((rect.maxY - rect.minY).toFixed(1)),
  };
}

/**
 * Kullanıcı tanımlı bölgeler için ayrı yerleşimler hesaplar, bölgeler arası taş çakışmasını engeller
 * ve katman kilidi/görünürlük bilgisini korur.
 */
export function calculateRegionalLayersPlacement(
  shape: ShapePreset,
  regions: StudioRegionLayer[],
  catalog: StoneSizeSpec[],
  baseSettings: PlacementSettings,
): PlacementResult {
  const start = performance.now();
  const placed: PlacedStone[] = [];
  const usedSizeIds = new Set<string>();

  for (const region of regions) {
    if (!region.visible) continue;
    const regionShape = buildRegionShape(shape, region);
    if (!regionShape) continue;
    const regionSizes = catalog.filter((s) => region.selectedSizeIds.includes(s.id));
    if (regionSizes.length === 0) continue;

    const regionSettings: PlacementSettings = {
      ...baseSettings,
      layoutMode: region.layoutMode,
      selectedSizeIds: region.selectedSizeIds,
      sizeRatios: region.sizeRatios,
      lineSizeId: regionSizes[0].id,
      borderSizeId: regionSizes[0].id,
      fillSizeId: regionSizes[regionSizes.length - 1].id,
    };

    const subResult = calculatePlacement(regionShape, regionSizes, regionSettings);
    for (const s of subResult.stones) {
      // Önceki bölgelerle aralık ihlali varsa yeni taşı atla
      const collides = placed.some((prev) => {
        const minDist =
          Math.max(prev.stoneDiameter + s.stoneDiameter, prev.holeDiameter + s.holeDiameter) / 2 +
          baseSettings.gap;
        return Math.hypot(prev.x - s.x, prev.y - s.y) + 1e-9 < minDist;
      });
      if (collides) continue;
      usedSizeIds.add(s.sizeId);
      placed.push({
        ...s,
        id: `${region.id}:${s.id}`,
        locked: region.locked || s.locked,
      });
    }
  }

  const sizes = catalog.filter((s) => usedSizeIds.has(s.id) || baseSettings.selectedSizeIds.includes(s.id));
  const result = buildPlacementResultFromStones({
    stones: placed,
    shape,
    sizes,
    settings: baseSettings,
    elapsedMs: performance.now() - start,
    initialStoneCount: placed.length,
    completedVariants: 1,
    optimizationLevel: baseSettings.optimizationLevel,
    ratioMode: baseSettings.ratioMode,
  });
  // Ek güvenlik: aralık kontrolü
  const clearance = checkClearances(placed, { stoneGap: baseSettings.gap, holeGap: baseSettings.gap, maxExamples: 0 });
  result.clearance = clearance;
  return result;
}
