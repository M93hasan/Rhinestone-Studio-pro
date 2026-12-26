import { placeStones } from '../../engine/placement.mjs';
import { checkClearances } from '../../engine/clearance.mjs';
import { placeAlongLine } from '../../engine/line-placement.mjs';
import { placeGridStones } from '../../engine/grid-placement.mjs';
import type { PlacedStone as EngineStone } from '../../engine/placement.mjs';
import type { PlacementResult, PlacementSettings, ShapePreset, StoneSizeSpec } from '../types/studio';

export function calculatePlacement(shape: ShapePreset, sizes: StoneSizeSpec[], settings: PlacementSettings): PlacementResult {
  if (!sizes.length) throw new Error('Önizleme için en az bir taş boyu seçin.');
  const start = performance.now();
  let placed;
  if (settings.layoutMode === 'line') {
    const size = sizes.find(s => s.id === settings.lineSizeId) ?? sizes[0];
    const rings = [{points: shape.outer, closed: !shape.isOpen}, ...shape.holes.map(points => ({points, closed:true}))];
    const diameter = settings.gapBasis === 'stone' ? size.stoneDiameter : size.holeDiameter;
    const minDistance = diameter + settings.gap;
    const cells = new Map<string, EngineStone[]>();
    placed = rings.flatMap(r => placeAlongLine({...r,size,gap:settings.gap,gapBasis:settings.gapBasis}).stones)
      .reduce<EngineStone[]>((kept, stone) => {
        const x = Math.floor(stone.x/minDistance), y = Math.floor(stone.y/minDistance);
        let collision = false;
        for (let dx=-1;dx<=1 && !collision;dx++) for (let dy=-1;dy<=1 && !collision;dy++)
          collision = (cells.get(`${x+dx},${y+dy}`) ?? []).some(prev =>
            Math.hypot(prev.x-stone.x, prev.y-stone.y) + 1e-9 < minDistance);
        if (!collision) {
          kept.push(stone);
          const key = `${x},${y}`;
          const cell = cells.get(key) ?? [];
          cell.push(stone);
          cells.set(key,cell);
        }
        return kept;
      }, []);
  } else if (settings.layoutMode === 'grid' || settings.layoutMode === 'honeycomb') {
    if (shape.isOpen) throw new Error('Açık çizgiler için çizgi takibini seçin.');
    const size = sizes.find(s => s.id === settings.lineSizeId) ?? sizes[0];
    placed = placeGridStones({
      outer: shape.outer,
      holes: shape.holes,
      size,
      gap: settings.gap,
      edgeGap: settings.edgeGap,
      gapBasis: settings.gapBasis,
      pattern: settings.layoutMode,
    });
  } else {
    if (shape.isOpen) throw new Error('Açık çizgiler için çizgi takibini seçin.');
    placed = placeStones({ outer: shape.outer, holes: shape.holes, sizes, gap: settings.gap,
      edgeGap: settings.edgeGap, gapBasis: settings.gapBasis, step: settings.step, seed: settings.seed });
  }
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
