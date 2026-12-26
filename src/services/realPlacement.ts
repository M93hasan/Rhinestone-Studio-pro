import { placeStones } from '../../engine/placement.mjs';
import { checkClearances } from '../../engine/clearance.mjs';
import type { PlacementResult, PlacementSettings, ShapePreset, StoneSizeSpec } from '../types/studio';

export function calculatePlacement(shape: ShapePreset, sizes: StoneSizeSpec[], settings: PlacementSettings): PlacementResult {
  if (!sizes.length) throw new Error('Önizleme için en az bir taş boyu seçin.');
  const start = performance.now();
  const placed = placeStones({
    outer: shape.outer, holes: shape.holes, sizes, gap: settings.gap,
    edgeGap: settings.edgeGap, gapBasis: settings.gapBasis, step: settings.step, seed: settings.seed,
  });
  const lookup = new Map(sizes.map(size => [size.id, size]));
  const countsBySize: Record<string, number> = Object.fromEntries(sizes.map(size => [size.id, 0]));
  const stones = placed.map((stone, index) => {
    const size = lookup.get(stone.id);
    if (!size) throw new Error('Bilinmeyen taş boyu.');
    countsBySize[size.id]++;
    return { ...stone, id: `${size.id}-${index + 1}`, sizeId: size.id, ssCode: size.ssCode, colorHex: size.colorHex };
  });
  return {
    stones, countsBySize, totalStones: stones.length, elapsedMs: Math.round(performance.now() - start),
    isMockPreview: false,
    clearance: checkClearances(placed, {stoneGap:settings.gap, holeGap:settings.gap, maxExamples:0}),
    warningMessage: settings.gapBasis === 'stone'
      ? 'Mesafe kontrolü taş çapına göredir; lazer delik çapları için çakışma güvencesi vermez.'
      : 'Mesafe kontrolü delik çapına göredir; gerçek taş çapları için çakışma güvencesi vermez.',
  };
}
