import {containsPoint} from './editGeometry';
import {orientedProfile} from '../../engine/stone-profile.mjs';
import { checkBoundaries } from './boundaryCheck';
import { buildPlacementResultFromStones } from './placementMetrics';
import type { PlacedStone, PlacementResult, PlacementSettings, Point2D, ShapePreset, StoneSizeSpec } from '../types/studio';

export type EditTool = 'pan' | 'brush' | 'measure' | 'select' | 'gradient' | 'add' | 'erase';
export type Edit = { kind: 'add' | 'erase'; stone: PlacedStone };

export function stoneAt(stones: PlacedStone[], point: Point2D) {
  let hit: PlacedStone | undefined;
  let best = Infinity;
  for (const stone of stones) {
    const d = Math.hypot(point.x - stone.x, point.y - stone.y);
    if (d < best && d <= Math.max(stone.stoneDiameter, stone.holeDiameter) / 2) {
      if(stone.form && stone.form!=='round' && !containsPoint(orientedProfile(stone).points,{x:point.x-stone.x,y:point.y-stone.y})) continue;
      best = d;
      hit = stone;
    }
  }
  return hit;
}

export function manualStone(point: Point2D, size: StoneSizeSpec, id: string): PlacedStone {
  return {
    x: +point.x.toFixed(6), y: +point.y.toFixed(6), id, sizeId: size.id, manual: true,
    form:size.form,width:size.width,height:size.height, ssCode: size.ssCode, stoneDiameter: size.stoneDiameter,
    holeDiameter: size.holeDiameter, colorHex: size.colorHex,
  };
}

function conflicts(a: PlacedStone, b: PlacedStone, gap: number) {
  return Math.hypot(a.x - b.x, a.y - b.y) + 1e-9 <
    Math.max(a.stoneDiameter + b.stoneDiameter, a.holeDiameter + b.holeDiameter) / 2 + gap;
}

export function blockedReason(shape: ShapePreset, settings: PlacementSettings, stones: PlacedStone[], next: PlacedStone) {
  if (!shape.isOpen) {
    const check = checkBoundaries(shape, [next], settings.edgeGap);
    if (check.stoneViolations || check.holeViolations) return 'Şeklin içinde, kenardan daha uzak bir nokta seç.';
  }
  if (stones.some(s => conflicts(s, next, settings.gap))) return 'Yeterli boşluk yok. Daha küçük bir taş seç veya konumu değiştir.';
  return '';
}

const key = (s: PlacedStone) => JSON.stringify([s.sizeId, s.x, s.y]);

// Reapply fixed manual centres after an automatic relayout. A removed
// automatic centre is addressed by geometry, never by a reused array index.
export function composeEdits(base: PlacementResult, edits: Edit[], catalog: StoneSizeSpec[],
  shape: ShapePreset, settings: PlacementSettings) {
  if (!edits.length) return base;
  const sizes = new Map(catalog.map(s => [s.id, s]));
  const fixed = new Map<string, PlacedStone>();
  const removed = new Set<string>();
  for (const {kind, stone} of edits) {
    if (kind === 'add') {
      const size = sizes.get(stone.sizeId);
      if (size) fixed.set(stone.id, {...stone,...manualStone(stone, size, stone.id)});
    } else if (stone.manual) fixed.delete(stone.id);
    else removed.add(key(stone));
  }
  const pins = [...fixed.values()];
  const stones = base.stones.filter(s => !s.manual && !removed.has(key(s)) &&
    !pins.some(p => conflicts(p, s, settings.gap)));
  stones.push(...pins);
  const used = new Set([...settings.selectedSizeIds, ...pins.map(p => p.sizeId)]);
  if (settings.contourSizeId) used.add(settings.contourSizeId);
  const result = buildPlacementResultFromStones({
    stones, settings, shape, sizes: catalog.filter(s => used.has(s.id)),
    initialStoneCount: base.totalStones, elapsedMs: base.elapsedMs,
    completedVariants: base.metrics?.completedVariants, ratioMode: settings.ratioMode,
    optimizationLevel: base.optimizationLevel,
  });
  result.targetRatios = base.targetRatios;
  if (result.metrics) result.metrics.targetRatios = base.targetRatios ?? {};
  return result;
}
