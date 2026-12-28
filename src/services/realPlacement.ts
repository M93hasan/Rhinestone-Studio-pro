import { placeStones } from '../../engine/placement.mjs';
import { placeNaturalSparse, placeFreeMix } from '../../engine/natural-variants.mjs';
import { placeDensityGradient, placeSizeGradient } from '../../engine/gradient-placement.mjs';
import { placeBorderAndFill } from '../../engine/border-fill-placement.mjs';
import {
  placeCircularRings,
  placeDiagonalRows,
  placeRadialOutward,
  placeSpiralStones,
} from '../../engine/pattern-placement.mjs';
import { placeWavyRows, placeMosaic, placeSteppedRings, placeRegional, placeMultipleLines } from '../../engine/extended-layouts.mjs';
import { placeDoubleLine } from '../../engine/double-line-placement.mjs';
import { checkClearances } from '../../engine/clearance.mjs';
import { placeContourStones } from '../../engine/contour-placement.mjs';
import { placeAlongLine } from '../../engine/line-placement.mjs';
import { placeGridStones } from '../../engine/grid-placement.mjs';
import { checkBoundaries } from './boundaryCheck';
import type { PlacedStone as EngineStone } from '../../engine/placement.mjs';
import type { PlacementResult, PlacementSettings, ShapePreset, StoneSizeSpec } from '../types/studio';

function buildPathRings(shape: ShapePreset) {
  const components = [{ outer: shape.outer, holes: shape.holes }, ...(shape.extraComponents ?? [])];
  return [
    ...components.flatMap((c, index) => [
      { points: c.outer, closed: index === 0 ? !shape.isOpen : true },
      ...c.holes.map((points) => ({ points, closed: true })),
    ]),
    ...(shape.detailContours ?? []).map((detail) => ({ points: detail.points, closed: true })),
    ...(shape.openPaths ?? []).map((openPath) => ({ points: openPath.points, closed: false })),
  ];
}

function cleanLinePoints(pts: ShapePreset['outer'], closed: boolean) {
  const cleaned: ShapePreset['outer'] = [];
  for (const p of pts) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-6) cleaned.push(p);
  }
  if (
    closed &&
    cleaned.length > 2 &&
    Math.hypot(cleaned[0].x - cleaned[cleaned.length - 1].x, cleaned[0].y - cleaned[cleaned.length - 1].y) <= 1e-6
  ) {
    cleaned.pop();
  }
  return cleaned;
}

export function calculatePlacement(shape: ShapePreset, sizes: StoneSizeSpec[], settings: PlacementSettings): PlacementResult {
  if (!sizes.length) throw new Error('Önizleme için en az bir taş boyu seçin.');
  const start = performance.now();
  const components = [{ outer: shape.outer, holes: shape.holes }, ...(shape.extraComponents ?? [])];
  let placed: EngineStone[] = [];
  let layoutWarning: string | undefined;

  const isLineMode = settings.layoutMode === 'line' || settings.layoutMode === 'double-line' || settings.layoutMode === 'multi-line';

  if (settings.layoutMode === 'line') {
    const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
    const rings = buildPathRings(shape);
    const diameter = settings.gapBasis === 'stone' ? size.stoneDiameter : size.holeDiameter;
    const minDistance = diameter + settings.gap;
    const cells = new Map<string, EngineStone[]>();
    placed = rings
      .flatMap((r) => {
        const pts = cleanLinePoints(r.points, r.closed);
        if (r.closed ? pts.length < 3 : pts.length < 2) return [];
        return placeAlongLine({ points: pts, closed: r.closed, size, gap: settings.gap, gapBasis: settings.gapBasis, normalOffset: settings.lineOffset ?? 0 }).stones;
      })
      .reduce<EngineStone[]>((kept, stone) => {
        const x = Math.floor(stone.x / minDistance);
        const y = Math.floor(stone.y / minDistance);
        let collision = false;
        for (let dx = -1; dx <= 1 && !collision; dx++) {
          for (let dy = -1; dy <= 1 && !collision; dy++) {
            collision = (cells.get(`${x + dx},${y + dy}`) ?? []).some(
              (prev) => Math.hypot(prev.x - stone.x, prev.y - stone.y) + 1e-9 < minDistance,
            );
          }
        }
        if (!collision) {
          kept.push(stone);
          const key = `${x},${y}`;
          const cell = cells.get(key) ?? [];
          cell.push(stone);
          cells.set(key, cell);
        }
        return kept;
      }, []);
  } else if (settings.layoutMode === 'multi-line') {
    const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
    placed = placeMultipleLines({rings:buildPathRings(shape),size,gap:settings.gap,gapBasis:settings.gapBasis,lineOffset:settings.doubleLineOffset ?? 1,side:settings.doubleLineSide ?? 'both',rowCount:settings.multiLineRows ?? 2});
  } else if (settings.layoutMode === 'double-line') {
    const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
    const rings = buildPathRings(shape);
    placed = placeDoubleLine({
      rings,
      size,
      gap: settings.gap,
      gapBasis: settings.gapBasis,
      lineOffset: settings.doubleLineOffset ?? 1.0,
      side: settings.doubleLineSide ?? 'both',
    });
  } else {
    if (shape.isOpen) throw new Error('Açık çizgiler için çizgi takibini veya çift çizgi takibini seçin.');

    if (settings.layoutMode === 'wave-rows' || settings.layoutMode === 'zigzag-rows') {
      const size = sizes.find(s => s.id === settings.lineSizeId) ?? sizes[0];
      placed = components.flatMap(c => placeWavyRows({ ...c, size, gap:settings.gap, edgeGap:settings.edgeGap, gapBasis:settings.gapBasis, amplitude:settings.waveAmplitude ?? 2, wavelength:settings.waveLength ?? 16, zigzag:settings.layoutMode === 'zigzag-rows' }));
    } else if (settings.layoutMode === 'mosaic') {
      placed = components.flatMap(c => placeMosaic({ ...c,sizes,gap:settings.gap,edgeGap:settings.edgeGap,gapBasis:settings.gapBasis }));
    } else if (settings.layoutMode === 'stepped-rings') {
      placed = components.flatMap(c => placeSteppedRings({ ...c,sizes,gap:settings.gap,edgeGap:settings.edgeGap,gapBasis:settings.gapBasis,ringGap:settings.ringGap ?? 0.8 }));
    } else if (settings.layoutMode === 'regional') {
      placed = components.flatMap(c => placeRegional({ ...c,sizes,gap:settings.gap,edgeGap:settings.edgeGap,gapBasis:settings.gapBasis,step:settings.step,seed:settings.seed,axis:settings.regionAxis ?? 'vertical',split:settings.regionSplit ?? 50,first:settings.regionFirst ?? 'grid',second:settings.regionSecond ?? 'natural-mixed' }));
    } else if (settings.layoutMode === 'contour') {
      const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
      placed = components.flatMap((component) =>
        placeContourStones({
          outer: component.outer,
          holes: component.holes,
          size,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: settings.gapBasis,
        }),
      );
    } else if (settings.layoutMode === 'grid' || settings.layoutMode === 'honeycomb') {
      const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
      const pattern = settings.layoutMode;
      placed = components.flatMap((component) =>
        placeGridStones({
          outer: component.outer,
          holes: component.holes,
          size,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: settings.gapBasis,
          pattern,
        }),
      );
    } else if (settings.layoutMode === 'natural-sparse') {
      placed = components.flatMap((component) =>
        placeNaturalSparse({
          outer: component.outer,
          holes: component.holes,
          sizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: settings.gapBasis,
          step: Math.max(0.6, settings.step * 0.8),
          seed: settings.seed,
          density: settings.density ?? 55,
        }),
      );
    } else if (settings.layoutMode === 'free-mix') {
      placed = components.flatMap((component) =>
        placeFreeMix({
          outer: component.outer,
          holes: component.holes,
          sizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: settings.gapBasis,
          step: Math.max(0.6, settings.step * 0.7),
          seed: settings.seed,
          density: settings.density ?? 75,
        }),
      );
    } else if (settings.layoutMode === 'density-gradient') {
      placed = components.flatMap((component) =>
        placeDensityGradient({
          outer: component.outer,
          holes: component.holes,
          sizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: settings.gapBasis,
          direction: settings.gradientDirection ?? 'right',
          startDensity: settings.startDensity ?? 100,
          endDensity: settings.endDensity ?? 20,
          step: Math.max(0.6, settings.step * 0.65),
          seed: settings.seed,
        }),
      );
    } else if (settings.layoutMode === 'size-gradient') {
      if (sizes.length < 2) {
        layoutWarning = 'Boy geçişi için 2 veya daha fazla taş boyu seçin; şu an yalnızca seçili tek boy kullanıldı.';
      }
      placed = components.flatMap((component) =>
        placeSizeGradient({
          outer: component.outer,
          holes: component.holes,
          sizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: settings.gapBasis,
          direction: settings.gradientDirection ?? 'right',
          step: Math.max(0.6, settings.step * 0.6),
          seed: settings.seed,
        }),
      );
    } else if (settings.layoutMode === 'diagonal-rows') {
      const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
      placed = components.flatMap((component) =>
        placeDiagonalRows({
          outer: component.outer,
          holes: component.holes,
          size,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: settings.gapBasis,
          angleDeg: settings.diagonalAngle ?? 45,
          rowGap: settings.rowGap ?? 1.0,
        }),
      );
    } else if (settings.layoutMode === 'border-fill') {
      const borderSize =
        sizes.find((s) => s.id === settings.borderSizeId) ??
        sizes.find((s) => s.id === settings.lineSizeId) ??
        sizes[0];
      const fillSize =
        sizes.find((s) => s.id === settings.fillSizeId) ??
        sizes[sizes.length - 1];
      const fillType = settings.borderFillType ?? 'natural-mixed';
      placed = components.flatMap((component) =>
        placeBorderAndFill({
          outer: component.outer,
          holes: component.holes,
          borderSize,
          fillType,
          fillSizes: sizes,
          fillSize,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: settings.gapBasis,
          step: settings.step,
          seed: settings.seed,
        }),
      );
    } else if (settings.layoutMode === 'circular' || settings.layoutMode === 'spiral') {
      const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
      const warnings: string[] = [];
      placed = components.flatMap((component) => {
        const out =
          settings.layoutMode === 'circular'
            ? placeCircularRings({
                outer: component.outer,
                holes: component.holes,
                size,
                gap: settings.gap,
                edgeGap: settings.edgeGap,
                gapBasis: settings.gapBasis,
                centerOffsetX: settings.centerOffsetX ?? 0,
                centerOffsetY: settings.centerOffsetY ?? 0,
                ringGap: settings.ringGap ?? 0.8,
              })
            : placeSpiralStones({
                outer: component.outer,
                holes: component.holes,
                size,
                gap: settings.gap,
                edgeGap: settings.edgeGap,
                gapBasis: settings.gapBasis,
                centerOffsetX: settings.centerOffsetX ?? 0,
                centerOffsetY: settings.centerOffsetY ?? 0,
                ringGap: settings.ringGap ?? 0.8,
              });
        if (out.warning) warnings.push(out.warning);
        return out.stones;
      });
      if (warnings.length > 0 && placed.length === 0) layoutWarning = warnings[0];
      else if (warnings.length > 0) layoutWarning = warnings[0];
      if (components.length > 1 && !layoutWarning) {
        layoutWarning = 'Çok parçalı şekillerde dairesel/spiral merkez her parça için ayrı hesaplanır.';
      }
    } else if (settings.layoutMode === 'radial-outward') {
      const warnings: string[] = [];
      placed = components.flatMap((component) => {
        const out = placeRadialOutward({
          outer: component.outer,
          holes: component.holes,
          sizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: settings.gapBasis,
          centerOffsetX: settings.centerOffsetX ?? 0,
          centerOffsetY: settings.centerOffsetY ?? 0,
          density: settings.density ?? 75,
          radialDirection: settings.radialDirection ?? 'center-dense',
          seed: settings.seed,
        });
        if (out.warning) warnings.push(out.warning);
        return out.stones;
      });
      if (warnings.length > 0) layoutWarning = warnings[0];
    } else {
      placed = components.flatMap((component) =>
        placeStones({
          outer: component.outer,
          holes: component.holes,
          sizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: settings.gapBasis,
          step: settings.step,
          seed: settings.seed,
        }),
      );
    }
  }

  if (components.length > 1 && !isLineMode) {
    const diameter = (s: { stoneDiameter: number; holeDiameter: number }) =>
      settings.gapBasis === 'stone' ? s.stoneDiameter : s.holeDiameter;
    const cellSize = Math.max(...sizes.map((s) => diameter(s))) + settings.gap;
    const cells = new Map<string, EngineStone[]>();
    placed = placed.filter((stone) => {
      const x = Math.floor(stone.x / cellSize);
      const y = Math.floor(stone.y / cellSize);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (
            (cells.get(`${x + dx},${y + dy}`) ?? []).some(
              (prev) =>
                Math.hypot(prev.x - stone.x, prev.y - stone.y) + 1e-9 <
                (diameter(prev) + diameter(stone)) / 2 + settings.gap,
            )
          ) {
            return false;
          }
        }
      }
      const key = `${x},${y}`;
      const cell = cells.get(key) ?? [];
      cell.push(stone);
      cells.set(key, cell);
      return true;
    });
  }
  // Keep a deterministic proportion of each size; thinning never moves or resizes stones.
  if (!['natural-sparse', 'free-mix', 'radial-outward'].includes(settings.layoutMode) && (settings.density ?? 100) < 100) {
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
  if (placed.length === 0 && !layoutWarning) layoutWarning = 'Seçili ayarlarla taş yerleşemedi.';
  const lookup = new Map(sizes.map(size => [size.id, size]));
  const countsBySize: Record<string, number> = Object.fromEntries(sizes.map(size => [size.id, 0]));
  const stones = placed.map((stone, index) => {
    const size = lookup.get(stone.id);
    if (!size) throw new Error('Bilinmeyen taş boyu.');
    countsBySize[size.id]++;
    return {
      ...stone,
      id: `${size.id}-${index + 1}`,
      sizeId: size.id,
      ssCode: size.ssCode,
      colorHex: size.colorHex,
    };
  });

  return {
    stones,
    countsBySize,
    totalStones: stones.length,
    elapsedMs: Math.round(performance.now() - start),
    isMockPreview: false,
    clearance: checkClearances(placed, { stoneGap: settings.gap, holeGap: settings.gap, maxExamples: 0 }),
    boundary: isLineMode ? undefined : checkBoundaries(shape, placed, settings.edgeGap),
    warningMessage:
      settings.gapBasis === 'stone'
        ? 'Mesafe kontrolü taş çapına göredir; lazer delik çapları için çakışma güvencesi vermez.'
        : 'Mesafe kontrolü delik çapına göredir; gerçek taş çapları için çakışma güvencesi vermez.',
    layoutWarning,
  };
}


