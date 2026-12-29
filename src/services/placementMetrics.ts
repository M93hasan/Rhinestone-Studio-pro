import { checkClearances } from '../../engine/clearance.mjs';
import { checkBoundaries } from './boundaryCheck';
import { getNormalizedTargetRatios } from './ratioUtils';
import type {
  GapBasis,
  OptimizationLevel,
  OptimizationMetrics,
  PlacedStone,
  PlacementResult,
  PlacementSettings,
  Point2D,
  RatioMode,
  ShapePreset,
  StoneSizeSpec,
} from '../types/studio';

export function computeRingArea(ring: Point2D[]): number {
  if (ring.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function computeShapeArea(shape: ShapePreset): number {
  if (shape.isOpen) return 0;
  const components = [{ outer: shape.outer, holes: shape.holes }, ...(shape.extraComponents ?? [])];
  let total = 0;
  for (const comp of components) {
    const outerArea = computeRingArea(comp.outer);
    const holeArea = comp.holes.reduce((acc, hole) => acc + computeRingArea(hole), 0);
    total += Math.max(0, outerArea - holeArea);
  }
  return total;
}

export function computeMinimumGaps(
  stones: Array<{ x: number; y: number; stoneDiameter: number; holeDiameter: number }>,
): { minimumStoneGap: number | null; minimumHoleGap: number | null } {
  const n = stones.length;
  if (n < 2) return { minimumStoneGap: null, minimumHoleGap: null };

  let minStoneGap = Infinity;
  let minHoleGap = Infinity;

  if (n <= 1500) {
    for (let i = 0; i < n; i++) {
      const a = stones[i];
      for (let j = i + 1; j < n; j++) {
        const b = stones[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const stoneGap = dist - (a.stoneDiameter + b.stoneDiameter) / 2;
        const holeGap = dist - (a.holeDiameter + b.holeDiameter) / 2;
        if (stoneGap < minStoneGap) minStoneGap = stoneGap;
        if (holeGap < minHoleGap) minHoleGap = holeGap;
      }
    }
  } else {
    const maxDiameter = stones.reduce((m, s) => Math.max(m, s.stoneDiameter, s.holeDiameter), 0);
    const cellSize = Math.max(1, maxDiameter + 8);
    const cells = new Map<string, number[]>();
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(stones[i].x / cellSize);
      const cy = Math.floor(stones[i].y / cellSize);
      const key = `${cx},${cy}`;
      const bucket = cells.get(key);
      if (bucket) bucket.push(i);
      else cells.set(key, [i]);
    }
    for (let i = 0; i < n; i++) {
      const a = stones[i];
      const cx = Math.floor(a.x / cellSize);
      const cy = Math.floor(a.y / cellSize);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const bucket = cells.get(`${cx + dx},${cy + dy}`);
          if (!bucket) continue;
          for (let k = 0; k < bucket.length; k++) {
            const j = bucket[k];
            if (j <= i) continue;
            const b = stones[j];
            const dist = Math.hypot(a.x - b.x, a.y - b.y);
            const stoneGap = dist - (a.stoneDiameter + b.stoneDiameter) / 2;
            const holeGap = dist - (a.holeDiameter + b.holeDiameter) / 2;
            if (stoneGap < minStoneGap) minStoneGap = stoneGap;
            if (holeGap < minHoleGap) minHoleGap = holeGap;
          }
        }
      }
    }
    // Fallback if stones are unusually far apart (> 8mm between nearest neighbors)
    if (!Number.isFinite(minStoneGap) || !Number.isFinite(minHoleGap)) {
      for (let i = 0; i < n; i++) {
        const a = stones[i];
        for (let j = i + 1; j < n; j++) {
          const b = stones[j];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          const stoneGap = dist - (a.stoneDiameter + b.stoneDiameter) / 2;
          const holeGap = dist - (a.holeDiameter + b.holeDiameter) / 2;
          if (stoneGap < minStoneGap) minStoneGap = stoneGap;
          if (holeGap < minHoleGap) minHoleGap = holeGap;
        }
      }
    }
  }

  return {
    minimumStoneGap: Number.isFinite(minStoneGap) ? Number(minStoneGap.toFixed(3)) : null,
    minimumHoleGap: Number.isFinite(minHoleGap) ? Number(minHoleGap.toFixed(3)) : null,
  };
}

export function getRatioTolerance(ratioMode: RatioMode | undefined, totalStones: number): number {
  switch (ratioMode) {
    case 'strict':
      return Math.max(1.5, totalStones > 0 ? 100 / totalStones + 0.5 : 1.5);
    case 'density':
    case 'free-fill':
      return 5;
    case 'balanced':
    default:
      return 2;
  }
}

export function isRatioWithinTolerance(
  targetPct: number | undefined,
  actualPct: number | undefined,
  ratioMode: RatioMode | undefined,
  totalStones: number,
): boolean {
  if (targetPct === undefined || actualPct === undefined) return true;
  if (targetPct <= 0) return actualPct === 0;
  const tol = getRatioTolerance(ratioMode, totalStones);
  return Math.abs(actualPct - targetPct) <= tol + 1e-6;
}

export function computeMaxRatioDeviation(
  targetRatios: Record<string, number> | undefined,
  actualRatios: Record<string, number> | undefined,
  sizeIds: string[],
): number {
  if (!targetRatios || !actualRatios || sizeIds.length === 0) return 0;
  let maxDev = 0;
  for (const id of sizeIds) {
    const t = targetRatios[id];
    const a = actualRatios[id];
    if (typeof t === 'number' && typeof a === 'number') {
      maxDev = Math.max(maxDev, Math.abs(a - t));
    }
  }
  return Number(maxDev.toFixed(2));
}

export function getActiveCollisionCount(
  clearance: PlacementResult['clearance'] | undefined,
  gapBasis: GapBasis,
): number {
  if (!clearance) return 0;
  return gapBasis === 'stone' ? clearance.stone.violations : clearance.hole.violations;
}

export function getActiveBoundaryViolationCount(
  boundary: PlacementResult['boundary'] | undefined,
  gapBasis: GapBasis,
): number {
  if (!boundary) return 0;
  return gapBasis === 'stone' ? boundary.stoneViolations : boundary.holeViolations;
}

export function computeActualRatios(
  countsBySize: Record<string, number>,
  sizes: StoneSizeSpec[],
  totalStones: number,
): Record<string, number> {
  return Object.fromEntries(
    sizes.map((size) => [
      size.id,
      totalStones > 0 ? Number((((countsBySize[size.id] ?? 0) / totalStones) * 100).toFixed(2)) : 0,
    ]),
  );
}

export function computePlacementMetrics(params: {
  shape: ShapePreset;
  stones: PlacedStone[];
  sizes: StoneSizeSpec[];
  settings: PlacementSettings;
  countsBySize: Record<string, number>;
  targetRatios?: Record<string, number>;
  actualRatios: Record<string, number>;
  clearance: NonNullable<PlacementResult['clearance']>;
  boundary?: PlacementResult['boundary'];
  elapsedMs: number;
  initialStoneCount?: number;
  completedVariants?: number;
}): OptimizationMetrics {
  const {
    shape,
    stones,
    sizes,
    settings,
    countsBySize,
    targetRatios,
    actualRatios,
    clearance,
    boundary,
    elapsedMs,
    initialStoneCount = stones.length,
    completedVariants = 1,
  } = params;

  const shapeArea = computeShapeArea(shape);
  let stoneArea = 0;
  let holeArea = 0;
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    stoneArea += Math.PI * Math.pow(s.stoneDiameter / 2, 2);
    holeArea += Math.PI * Math.pow(s.holeDiameter / 2, 2);
  }

  const stoneCoveragePercent = shapeArea > 0 ? Number(((stoneArea / shapeArea) * 100).toFixed(2)) : 0;
  const holeCoveragePercent = shapeArea > 0 ? Number(((holeArea / shapeArea) * 100).toFixed(2)) : 0;
  const emptySpacePercent = shapeArea > 0 ? Number(Math.max(0, 100 - stoneCoveragePercent).toFixed(2)) : 0;
  const { minimumStoneGap, minimumHoleGap } = computeMinimumGaps(stones);

  const normalizedTargets =
    targetRatios ??
    Object.fromEntries(sizes.map((s) => [s.id, countsBySize[s.id] ? actualRatios[s.id] ?? 0 : 0]));

  return {
    totalStones: stones.length,
    initialStoneCount,
    addedStones: stones.length - initialStoneCount,
    stoneCoveragePercent,
    holeCoveragePercent,
    emptySpacePercent,
    minimumStoneGap,
    minimumHoleGap,
    collisionCount: getActiveCollisionCount(clearance, settings.gapBasis),
    boundaryViolationCount: getActiveBoundaryViolationCount(boundary, settings.gapBasis),
    targetRatios: normalizedTargets,
    actualRatios,
    elapsedMs: Math.max(0, Math.round(elapsedMs)),
    completedVariants,
  };
}

export function buildPlacementResultFromStones(params: {
  shape: ShapePreset;
  stones: PlacedStone[];
  sizes: StoneSizeSpec[];
  settings: PlacementSettings;
  elapsedMs: number;
  initialStoneCount?: number;
  completedVariants?: number;
  optimizationLevel?: OptimizationLevel;
  ratioMode?: RatioMode;
  layoutWarning?: string;
}): PlacementResult {
  const {
    shape,
    stones,
    sizes,
    settings,
    elapsedMs,
    initialStoneCount,
    completedVariants = 1,
    optimizationLevel,
    ratioMode,
    layoutWarning,
  } = params;

  const isLineMode = settings.layoutMode === 'line' || settings.layoutMode === 'double-line';
  const countsBySize: Record<string, number> = Object.fromEntries(sizes.map((s) => [s.id, 0]));
  for (const s of stones) {
    if (countsBySize[s.sizeId] !== undefined) countsBySize[s.sizeId]++;
  }
  const sizeIds = sizes.map((s) => s.id);
  const supportsRatios =
    settings.layoutMode === 'natural-mixed' ||
    settings.layoutMode === 'natural-sparse' ||
    settings.layoutMode === 'free-mix' ||
    (settings.layoutMode === 'border-fill' && (settings.borderFillType ?? 'natural-mixed') === 'natural-mixed');
  const targetRatios =
    supportsRatios && settings.sizeRatios !== undefined
      ? getNormalizedTargetRatios(settings.sizeRatios, sizeIds)
      : undefined;
  const actualRatios = computeActualRatios(countsBySize, sizes, stones.length);
  const clearance = checkClearances(stones, {
    stoneGap: settings.gap,
    holeGap: settings.gap,
    maxExamples: 0,
  });
  const boundary = isLineMode ? undefined : checkBoundaries(shape, stones, settings.edgeGap);
  const metrics = computePlacementMetrics({
    shape,
    stones,
    sizes,
    settings,
    countsBySize,
    targetRatios,
    actualRatios,
    clearance,
    boundary,
    elapsedMs,
    initialStoneCount,
    completedVariants,
  });

  const valid =
    clearance.stone.violations === 0 &&
    clearance.hole.violations === 0 &&
    (!boundary || (boundary.stoneViolations === 0 && boundary.holeViolations === 0));

  return {
    stones,
    countsBySize,
    totalStones: stones.length,
    elapsedMs: Math.round(elapsedMs),
    isMockPreview: false,
    clearance,
    boundary,
    targetRatios,
    actualRatios,
    metrics,
    valid,
    warnings: layoutWarning ? [layoutWarning] : [],
    layoutWarning,
    optimizationLevel,
    ratioMode,
    warningMessage:
      settings.gapBasis === 'stone'
        ? 'Mesafe kontrolü taş çapına göredir; lazer delik çapları için çakışma güvencesi vermez.'
        : 'Mesafe kontrolü delik çapına göredir; gerçek taş çapları için çakışma güvencesi vermez.',
  };
}
