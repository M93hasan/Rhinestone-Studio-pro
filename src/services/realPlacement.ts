import { placeStones } from '../../engine/placement.mjs';
import { checkClearances } from '../../engine/clearance.mjs';
import { placeContourStones } from '../../engine/contour-placement.mjs';
import { placeAlongLine } from '../../engine/line-placement.mjs';
import { placeGridStones } from '../../engine/grid-placement.mjs';
import { checkBoundaries } from './boundaryCheck';
import type { PlacedStone as EngineStone } from '../../engine/placement.mjs';
import type { PlacementResult, PlacementSettings, ShapePreset, StoneSizeSpec } from '../types/studio';

export function calculatePlacement(shape: ShapePreset, sizes: StoneSizeSpec[], settings: PlacementSettings): PlacementResult {
  if (!sizes.length) throw new Error('Önizleme için en az bir taş boyu seçin.');
  const start = performance.now();
  const components = [{outer:shape.outer,holes:shape.holes}, ...(shape.extraComponents ?? [])];
  let placed;
  if (settings.layoutMode === 'line') {
    const size = sizes.find(s => s.id === settings.lineSizeId) ?? sizes[0];
    const rings: Array<{ points: typeof shape.outer; closed: boolean }> = [
      ...components.flatMap((c, index) => [
        { points: c.outer, closed: index === 0 ? !shape.isOpen : true },
        ...c.holes.map(points => ({ points, closed: true })),
      ]),
      ...(shape.detailContours ?? []).map(detail => ({ points: detail.points, closed: true })),
      ...(shape.openPaths ?? []).map(openPath => ({ points: openPath.points, closed: false })),
    ];
    const diameter = settings.gapBasis === 'stone' ? size.stoneDiameter : size.holeDiameter;
    const minDistance = diameter + settings.gap;
    const cells = new Map<string, EngineStone[]>();
    const cleanLinePoints = (pts: typeof shape.outer, closed: boolean) => {
      const cleaned: typeof shape.outer = [];
      for (const p of pts) {
        const prev = cleaned[cleaned.length - 1];
        if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-6) cleaned.push(p);
      }
      if (closed && cleaned.length > 2 && Math.hypot(cleaned[0].x - cleaned[cleaned.length - 1].x, cleaned[0].y - cleaned[cleaned.length - 1].y) <= 1e-6) {
        cleaned.pop();
      }
      return cleaned;
    };
    placed = rings.flatMap(r => {
      const pts = cleanLinePoints(r.points, r.closed);
      if (r.closed ? pts.length < 3 : pts.length < 2) return [];
      return placeAlongLine({ points: pts, closed: r.closed, size, gap: settings.gap, gapBasis: settings.gapBasis }).stones;
    })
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
  } else if (settings.layoutMode === 'contour') {
    if (shape.isOpen) throw new Error('Açık çizgiler için çizgi takibini seçin.');
    const size = sizes.find(s => s.id === settings.lineSizeId) ?? sizes[0];
    placed = components.flatMap(component => placeContourStones({
      outer: component.outer,
      holes: component.holes,
      size,
      gap: settings.gap,
      edgeGap: settings.edgeGap,
      gapBasis: settings.gapBasis,
    }));
  } else if (settings.layoutMode === 'grid' || settings.layoutMode === 'honeycomb') {
    if (shape.isOpen) throw new Error('Açık çizgiler için çizgi takibini seçin.');
    const size = sizes.find(s => s.id === settings.lineSizeId) ?? sizes[0];
    const pattern = settings.layoutMode;
    placed = components.flatMap(component => placeGridStones({
      outer: component.outer,
      holes: component.holes,
      size,
      gap: settings.gap,
      edgeGap: settings.edgeGap,
      gapBasis: settings.gapBasis,
      pattern,
    }));
  } else {
    if (shape.isOpen) throw new Error('Açık çizgiler için çizgi takibini seçin.');
    placed = components.flatMap(component => placeStones({ outer: component.outer, holes: component.holes, sizes, gap: settings.gap,
      edgeGap: settings.edgeGap, gapBasis: settings.gapBasis, step: settings.step, seed: settings.seed }));
  }
  if (components.length > 1 && settings.layoutMode !== 'line') {
    const diameter = (s:{stoneDiameter:number;holeDiameter:number}) => settings.gapBasis === 'stone' ? s.stoneDiameter : s.holeDiameter;
    const cellSize = Math.max(...sizes.map(s => diameter(s))) + settings.gap;
    const cells = new Map<string, EngineStone[]>();
    placed = placed.filter(stone => {
      const x=Math.floor(stone.x/cellSize), y=Math.floor(stone.y/cellSize);
      for(let dx=-1;dx<=1;dx++) for(let dy=-1;dy<=1;dy++)
        if((cells.get(`${x+dx},${y+dy}`) ?? []).some(prev =>
          Math.hypot(prev.x-stone.x,prev.y-stone.y)+1e-9 < (diameter(prev)+diameter(stone))/2+settings.gap)) return false;
      const key=`${x},${y}`, cell=cells.get(key) ?? [];
      cell.push(stone); cells.set(key,cell);
      return true;
    });
  }
  // Keep a deterministic proportion of each size; thinning never moves or resizes stones.
  if (settings.layoutMode === 'natural-mixed' && (settings.density ?? 100) < 100) {
    const density = Math.max(10, Math.min(100, settings.density ?? 100));
    const groups = new Map<string, Array<{ index: number; score: number }>>();
    placed.forEach((stone, index) => {
      let n = (index + 1) ^ Math.trunc(settings.seed);
      n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
      const score = (n ^ (n >>> 16)) >>> 0;
      const group = groups.get(stone.id) ?? []; group.push({ index, score }); groups.set(stone.id, group);
    });
    const keep = new Set<number>();
    for (const group of groups.values()) {
      group.sort((a, b) => a.score - b.score || a.index - b.index);
      for (const item of group.slice(0, Math.round(group.length * density / 100))) keep.add(item.index);
    }
    placed = placed.filter((_, index) => keep.has(index));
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
    boundary: settings.layoutMode === 'line' ? undefined : checkBoundaries(shape,placed,settings.edgeGap),
    warningMessage: settings.gapBasis === 'stone'
      ? 'Mesafe kontrolü taş çapına göredir; lazer delik çapları için çakışma güvencesi vermez.'
      : 'Mesafe kontrolü delik çapına göredir; gerçek taş çapları için çakışma güvencesi vermez.',
  };
}


