import {stoneArea} from './forms';
import { optimizePlacement } from '../../engine/optimization/index.mjs';
import { checkClearances } from '../../engine/clearance.mjs';
import { checkBoundaries } from './boundaryCheck';
import { computeShapeArea, computeActualRatios, computePlacementMetrics } from './placementMetrics';
import { getNormalizedTargetRatios } from './ratioUtils';
import type { PlacedStone as EngineStone } from '../../engine/placement.mjs';
import type {
  GapBasis,
  OptimizationLevel,
  OptimizationMetrics,
  OptimizationProgress,
  PlacedStone,
  PlacementResult,
  PlacementSettings,
  Point2D,
  RatioMode,
  ShapePreset,
  StoneSizeSpec,
} from '../types/studio';

/**
 * Shared contract matching engine/optimization/index.mjs (Agent 1 - ChatGPT Codex).
 */
export interface OptimizerInput {
  outer: Point2D[];
  holes: Point2D[][];
  sizes: StoneSizeSpec[];
  gap: number;
  edgeGap: number;
  gapBasis: GapBasis | 'both';
  step: number;
  seed: number;
  targetCount?: number;
  ratios?: Record<string, number>;
  density?: number;
  spreadLarge?: boolean;
  dispersion?: number;
}

export interface OptimizerOptions {
  optimizationLevel?: OptimizationLevel;
  ratioMode?: RatioMode;
  timeBudgetMs?: number;
  maxVariants?: number;
  onProgress?: (progress: OptimizationProgress) => void;
  shouldCancel?: () => boolean;
}

export interface OptimizerResult {
  stones: EngineStone[];
  metrics: OptimizationMetrics;
  valid: boolean;
  warnings: string[];
}

export type ExternalOptimizePlacementFn = (
  input: OptimizerInput,
  options?: OptimizerOptions,
) => OptimizerResult | Promise<OptimizerResult>;

let registeredExternalOptimizer: ExternalOptimizePlacementFn | null = null;

export function registerExternalOptimizer(fn: ExternalOptimizePlacementFn | null): void {
  registeredExternalOptimizer = fn ?? optimizePlacement;
}

// Both the module Worker and the main-thread adapter load this module.
registerExternalOptimizer(optimizePlacement);

export function hasExternalOptimizer(): boolean {
  return registeredExternalOptimizer !== null;
}

export function getDefaultVariantCount(level: OptimizationLevel): number {
  switch (level) {
    case 'quick':
      return 1;
    case 'balanced':
      return 3;
    case 'dense':
      return 8;
    case 'maximum':
      return 20;
    case 'ultra':
      return 50;
  }
}

export function getDefaultTimeBudgetMs(level: OptimizationLevel): number {
  switch (level) {
    case 'quick':
      return 500;
    case 'balanced':
      return 2000;
    case 'dense':
      return 5000;
    case 'maximum':
      return 15000;
    case 'ultra':
      return 60000;
  }
}

function mapEngineStonesToPlaced(
  engineStones: EngineStone[],
  lookup: Map<string, StoneSizeSpec>,
): { stones: PlacedStone[]; countsBySize: Record<string, number> } {
  const countsBySize: Record<string, number> = {};
  for (const id of lookup.keys()) countsBySize[id] = 0;

  const stones: PlacedStone[] = engineStones.map((stone, index) => {
    const size = lookup.get(stone.id);
    if (!size) throw new Error('Bilinmeyen taş boyu.');
    countsBySize[size.id] = (countsBySize[size.id] ?? 0) + 1;
    return {
      ...stone,
      id: `${size.id}-${index + 1}`,
      sizeId: size.id,
      form:size.form,width:size.width,height:size.height, ssCode: size.ssCode,
      colorHex: size.colorHex,
    };
  });
  return { stones, countsBySize };
}

function deduplicateMultiComponentStones(
  stones: EngineStone[],
  sizes: StoneSizeSpec[],
  gap: number,
): EngineStone[] {
  const diameter = (s: { stoneDiameter: number; holeDiameter: number }) =>
    Math.max(s.stoneDiameter,s.holeDiameter);
  const cellSize = Math.max(...sizes.map((s) => diameter(s))) + gap;
  const cells = new Map<string, EngineStone[]>();
  return stones.filter((stone) => {
    const x = Math.floor(stone.x / cellSize);
    const y = Math.floor(stone.y / cellSize);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (
          (cells.get(`${x + dx},${y + dy}`) ?? []).some(
            (prev) =>
              Math.hypot(prev.x - stone.x, prev.y - stone.y) + 1e-9 <
              (diameter(prev) + diameter(stone)) / 2 + gap,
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

export async function runNaturalMixedOptimization(params: {
  shape: ShapePreset;
  sizes: StoneSizeSpec[];
  settings: PlacementSettings;
  optimizationLevel: OptimizationLevel;
  ratioMode: RatioMode;
  timeBudgetMs?: number;
  maxVariants?: number;
  initialStoneCount?: number;
  onProgress?: (progress: OptimizationProgress) => void;
  shouldCancel?: () => boolean;
}): Promise<PlacementResult> {
  const {
    shape,
    sizes,
    settings,
    optimizationLevel,
    ratioMode,
    timeBudgetMs = getDefaultTimeBudgetMs(optimizationLevel),
    maxVariants = getDefaultVariantCount(optimizationLevel),
    initialStoneCount,
    onProgress,
    shouldCancel,
  } = params;

  const start = performance.now();
  const components = [{ outer: shape.outer, holes: shape.holes }, ...(shape.extraComponents ?? [])];
  const sizeIds = sizes.map((s) => s.id);
  const hasExplicitRatios = settings.sizeRatios !== undefined;
  const targetRatios = hasExplicitRatios ? getNormalizedTargetRatios(settings.sizeRatios, sizeIds) : undefined;
  const activeEngineRatios = hasExplicitRatios
    ? Object.fromEntries(sizeIds.map((id) => [id, Math.max(0, settings.sizeRatios?.[id] ?? 0)]))
    : undefined;
  const lookup = new Map(sizes.map((s) => [s.id, s]));

  // Never use stones whose ratio is explicitly 0%
  const nonZeroSizes = activeEngineRatios
    ? sizes.filter((s) => (activeEngineRatios[s.id] ?? 0) > 0)
    : sizes;

  if (nonZeroSizes.length === 0) {
    const emptyCounts = Object.fromEntries(sizes.map((s) => [s.id, 0]));
    const actualRatios = computeActualRatios(emptyCounts, sizes, 0);
    const clearance = checkClearances([], { stoneGap: settings.gap, holeGap: settings.gap, maxExamples: 0 });
    const boundary = checkBoundaries(shape, [], settings.edgeGap);
    const metrics = computePlacementMetrics({
      shape,
      stones: [],
      sizes,
      settings,
      countsBySize: emptyCounts,
      targetRatios,
      actualRatios,
      clearance,
      boundary,
      elapsedMs: Math.round(performance.now() - start),
      initialStoneCount: initialStoneCount ?? 0,
      completedVariants: 0,
    });
    return {
      stones: [],
      countsBySize: emptyCounts,
      totalStones: 0,
      elapsedMs: metrics.elapsedMs,
      isMockPreview: false,
      clearance,
      boundary,
      targetRatios,
      actualRatios,
      metrics,
      valid: true,
      warnings: ['Seçili taş boylarının oranı %0 olduğu için taş yerleştirilmedi.'],
      layoutWarning: 'Seçili taş boylarının oranı %0 olduğu için taş yerleştirilmedi.',
      optimizationLevel,
      ratioMode,
      warningMessage: 'Yerleşim ve kesim için gerçek taş çapları kullanılır.',
    };
  }

  let bestEngineStones: EngineStone[] = [];
  let externalMetrics: OptimizationMetrics | undefined;
  let externalWarnings: string[] = [];
  let externalValid: boolean | undefined;
  let completedVariants = 0;

  if (registeredExternalOptimizer) {
    if (components.length === 1) {
      const area=sizes.some(s=>s.form && s.form!=='round')?computeShapeArea(shape):0;
      let latestSnapshot: PlacedStone[] | undefined;
      const optimizerResult = await registeredExternalOptimizer(
        {
          outer: components[0].outer,
          holes: components[0].holes,
          sizes: nonZeroSizes,
          targetCount: settings.sizeCounts ? sizes.reduce((n,s)=>n+(settings.sizeCounts?.[s.id] ?? 0),0) : undefined,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: sizes.some(s=>s.holeDiameter!==s.stoneDiameter) ? 'both' : settings.gapBasis,
          step: settings.step,
          seed: settings.seed,
          ratios: activeEngineRatios,
          density: settings.density ?? 100,
          spreadLarge: settings.spreadLarge,
          dispersion: settings.dispersion,
        },
        {
          optimizationLevel,
          ratioMode,
          timeBudgetMs,
          maxVariants,
          onProgress: (p) => {
            if (!onProgress) return;
            if (p.bestStones) latestSnapshot = mapEngineStonesToPlaced(p.bestStones, lookup).stones;
            onProgress({
              ...p,
              ...(area>0 && latestSnapshot ? {bestCoveragePercent:latestSnapshot.reduce((sum,s)=>sum+stoneArea(s),0)*100/area}:{}),
              initialStoneCount: initialStoneCount ?? p.initialStoneCount,
              bestStones: latestSnapshot,
            });
          },
          shouldCancel: () => shouldCancel?.() ?? false,
        },
      );
      bestEngineStones = optimizerResult.stones ?? [];
      externalMetrics = optimizerResult.metrics;
      externalWarnings = optimizerResult.warnings ?? [];
      externalValid = optimizerResult.valid;
      completedVariants = optimizerResult.metrics?.completedVariants ?? maxVariants;
    } else {
      const parts: EngineStone[] = [];
      const remaining = settings.sizeCounts && Object.fromEntries(nonZeroSizes.map(s=>[s.id,settings.sizeCounts?.[s.id] ?? 0]));
      let totalCompleted = 0;
      for (let idx = 0; idx < components.length; idx++) {
        if (shouldCancel?.()) break;
        const targetCount = remaining ? Object.values(remaining).reduce((n,value)=>n+value,0) : undefined;
        if (targetCount === 0) break;
        const comp = components[idx];
        const compRes = await registeredExternalOptimizer(
          {
            outer: comp.outer,
            holes: comp.holes,
            sizes: nonZeroSizes,
            targetCount,
            gap: settings.gap,
            edgeGap: settings.edgeGap,
            gapBasis: sizes.some(s=>s.holeDiameter!==s.stoneDiameter) ? 'both' : settings.gapBasis,
            step: settings.step,
            seed: settings.seed + idx * 17,
            ratios: remaining ? {...remaining} : activeEngineRatios,
            density: settings.density ?? 100,
            spreadLarge: settings.spreadLarge,
            dispersion: settings.dispersion,
          },
          {
            optimizationLevel,
            ratioMode,
            timeBudgetMs: Math.max(500, Math.round(timeBudgetMs / components.length)),
            maxVariants: Math.max(1, Math.round(maxVariants / components.length)),
            shouldCancel,
          },
        );
        if (!compRes.valid) externalValid = false;
        parts.push(...(compRes.stones ?? []));
        if (remaining) for (const stone of compRes.stones ?? []) {
          remaining[stone.id] = Math.max(0,remaining[stone.id]-1);
        }
        totalCompleted += compRes.metrics?.completedVariants ?? 1;
        externalWarnings.push(...(compRes.warnings ?? []));
      }
      bestEngineStones = deduplicateMultiComponentStones(parts, nonZeroSizes, settings.gap);
      completedVariants = totalCompleted;
    }
  } else {
    throw new Error('Yerleşim motoru yüklenemedi.');
  }

  const { stones, countsBySize } = mapEngineStonesToPlaced(bestEngineStones, lookup);
  const actualRatios = computeActualRatios(countsBySize, sizes, stones.length);
  const clearance = checkClearances(bestEngineStones, {
    stoneGap: settings.gap,
    holeGap: settings.gap,
    maxExamples: 0,
  });
  const boundary = checkBoundaries(shape, bestEngineStones, settings.edgeGap);
  const elapsedMs = Math.round(performance.now() - start);

  const computedMetrics = computePlacementMetrics({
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
    initialStoneCount: initialStoneCount ?? externalMetrics?.initialStoneCount ?? stones.length,
    completedVariants,
  });

  const mergedMetrics: OptimizationMetrics = externalMetrics
    ? {
        ...computedMetrics,
        ...externalMetrics,
        totalStones: stones.length,
        initialStoneCount: initialStoneCount ?? externalMetrics.initialStoneCount ?? computedMetrics.initialStoneCount,
        addedStones:
          stones.length -
          (initialStoneCount ?? externalMetrics.initialStoneCount ?? computedMetrics.initialStoneCount),
        stoneCoveragePercent:computedMetrics.stoneCoveragePercent,
        holeCoveragePercent:computedMetrics.holeCoveragePercent,
        emptySpacePercent:computedMetrics.emptySpacePercent,
        actualRatios: externalMetrics.actualRatios ?? actualRatios,
        targetRatios: externalMetrics.targetRatios ?? computedMetrics.targetRatios,
        collisionCount: Math.max(externalMetrics.collisionCount ?? 0, computedMetrics.collisionCount),
        boundaryViolationCount: Math.max(
          externalMetrics.boundaryViolationCount ?? 0,
          computedMetrics.boundaryViolationCount,
        ),
        elapsedMs: externalMetrics.elapsedMs ?? elapsedMs,
        completedVariants: externalMetrics.completedVariants ?? completedVariants,
      }
    : computedMetrics;

  const valid =
    (externalValid ?? true) &&
    clearance.stone.violations === 0 &&
    clearance.hole.violations === 0 &&
    boundary.stoneViolations === 0 &&
    boundary.holeViolations === 0;

  let ratioNotice: string | undefined;
  if (targetRatios && stones.length > 0 && nonZeroSizes.length >= 2) {
    const maxDiff = Math.max(...nonZeroSizes.map((s) => Math.abs((actualRatios[s.id] ?? 0) - (targetRatios[s.id] ?? 0))));
    const tolerance = ratioMode === 'strict' ? 2 : ratioMode === 'balanced' ? 2.5 : 5;
    if (maxDiff > tolerance) {
      ratioNotice =
        'Geometrik alan ve taş arası mesafe sınırları nedeniyle gerçekleşen adet oranları hedeflenen yüzdenin biraz dışında oluştu.';
    }
  }

  return {
    stones,
    countsBySize,
    totalStones: stones.length,
    elapsedMs: mergedMetrics.elapsedMs,
    isMockPreview: false,
    clearance,
    boundary,
    targetRatios,
    actualRatios,
    ratioNotice,
    metrics: mergedMetrics,
    valid,
    warnings: externalWarnings,
    layoutWarning: externalWarnings.find(w => w !== 'time-budget') ?? (stones.length === 0 ? 'Seçili ayarlarla taş yerleşemedi.' : undefined),
    optimizationLevel,
    ratioMode,
    warningMessage: 'Yerleşim ve kesim için gerçek taş çapları kullanılır.',
  };
}
