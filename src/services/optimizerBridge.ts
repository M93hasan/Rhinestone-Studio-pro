import { placeStones } from '../../engine/placement.mjs';
import { checkClearances } from '../../engine/clearance.mjs';
import { checkBoundaries } from './boundaryCheck';
import { computeActualRatios, computePlacementMetrics } from './placementMetrics';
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
  gapBasis: GapBasis;
  step: number;
  seed: number;
  ratios?: Record<string, number>;
  density?: number;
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
  registeredExternalOptimizer = fn;
}

export function hasExternalOptimizer(): boolean {
  return registeredExternalOptimizer !== null;
}

export function getDefaultVariantCount(level: OptimizationLevel): number {
  switch (level) {
    case 'quick':
      return 1;
    case 'balanced':
      return 4;
    case 'dense':
      return 8;
    case 'maximum':
      return 16;
    case 'ultra':
      return 28;
  }
}

export function getDefaultTimeBudgetMs(level: OptimizationLevel): number {
  switch (level) {
    case 'quick':
      return 1500;
    case 'balanced':
      return 3500;
    case 'dense':
      return 7000;
    case 'maximum':
      return 14000;
    case 'ultra':
      return 28000;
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
      ssCode: size.ssCode,
      colorHex: size.colorHex,
    };
  });
  return { stones, countsBySize };
}

function deduplicateMultiComponentStones(
  stones: EngineStone[],
  sizes: StoneSizeSpec[],
  gap: number,
  gapBasis: GapBasis,
): EngineStone[] {
  const diameter = (s: { stoneDiameter: number; holeDiameter: number }) =>
    gapBasis === 'stone' ? s.stoneDiameter : s.holeDiameter;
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

function applyDensityThinning(
  placed: EngineStone[],
  densityValue: number,
  seed: number,
): EngineStone[] {
  if (densityValue >= 100) return placed;
  const density = Math.max(10, Math.min(100, densityValue));
  const groups = new Map<string, Array<{ index: number; score: number }>>();
  placed.forEach((stone, index) => {
    let n = (index + 1) ^ Math.trunc(seed);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    const score = (n ^ (n >>> 16)) >>> 0;
    const group = groups.get(stone.id) ?? [];
    group.push({ index, score });
    groups.set(stone.id, group);
  });
  const keep = new Set<number>();
  for (const group of groups.values()) {
    group.sort((a, b) => a.score - b.score || a.index - b.index);
    for (const item of group.slice(0, Math.round((group.length * density) / 100))) {
      keep.add(item.index);
    }
  }
  return placed.filter((_, index) => keep.has(index));
}

/**
 * Runs natural-mixed optimization via the external Agent 1 optimizer when available,
 * or via the baseline placeStones engine while Agent 1's PR is in progress.
 */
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
      warningMessage:
        settings.gapBasis === 'stone'
          ? 'Mesafe kontrolü taş çapına göredir; lazer delik çapları için çakışma güvencesi vermez.'
          : 'Mesafe kontrolü delik çapına göredir; gerçek taş çapları için çakışma güvencesi vermez.',
    };
  }

  let bestEngineStones: EngineStone[] = [];
  let externalMetrics: OptimizationMetrics | undefined;
  let externalWarnings: string[] = [];
  let externalValid: boolean | undefined;
  let completedVariants = 0;

  if (registeredExternalOptimizer) {
    if (components.length === 1) {
      const optimizerResult = await registeredExternalOptimizer(
        {
          outer: components[0].outer,
          holes: components[0].holes,
          sizes: nonZeroSizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: settings.gapBasis,
          step: settings.step,
          seed: settings.seed,
          ratios: activeEngineRatios,
          density: settings.density ?? 100,
        },
        {
          optimizationLevel,
          ratioMode,
          timeBudgetMs,
          maxVariants,
          onProgress: (p) => {
            if (!onProgress) return;
            const mappedBest = p.bestStones
              ? mapEngineStonesToPlaced(p.bestStones as unknown as EngineStone[], lookup).stones
              : undefined;
            onProgress({
              ...p,
              initialStoneCount: initialStoneCount ?? p.initialStoneCount,
              bestStones: mappedBest,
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
      let totalCompleted = 0;
      for (let idx = 0; idx < components.length; idx++) {
        if (shouldCancel?.()) break;
        const comp = components[idx];
        const compRes = await registeredExternalOptimizer(
          {
            outer: comp.outer,
            holes: comp.holes,
            sizes: nonZeroSizes,
            gap: settings.gap,
            edgeGap: settings.edgeGap,
            gapBasis: settings.gapBasis,
            step: settings.step,
            seed: settings.seed + idx * 17,
            ratios: activeEngineRatios,
            density: settings.density ?? 100,
          },
          {
            optimizationLevel,
            ratioMode,
            timeBudgetMs: Math.max(500, Math.round(timeBudgetMs / components.length)),
            maxVariants: Math.max(1, Math.round(maxVariants / components.length)),
            shouldCancel,
          },
        );
        parts.push(...(compRes.stones ?? []));
        totalCompleted += compRes.metrics?.completedVariants ?? 1;
        externalWarnings.push(...(compRes.warnings ?? []));
      }
      bestEngineStones = deduplicateMultiComponentStones(parts, nonZeroSizes, settings.gap, settings.gapBasis);
      completedVariants = totalCompleted;
    }
  } else {
    // Pre-PR bridge: executes real placeStones engine across variants and streams real progress.
    const variantLimit =
      optimizationLevel === 'quick' || optimizationLevel === 'balanced'
        ? 1
        : optimizationLevel === 'dense'
          ? onProgress
            ? 2
            : 1
          : Math.min(maxVariants, 6);
    let baselineCount = initialStoneCount ?? 0;

    for (let v = 0; v < variantLimit; v++) {
      if (shouldCancel?.()) break;
      const variantSeed = settings.seed + v;
      const variantStep =
        optimizationLevel === 'quick' || v === 0
          ? settings.step
          : Math.max(0.75, Number((settings.step * (v % 2 === 1 ? 0.9 : 0.8)).toFixed(2)));

      let candidate = components.flatMap((component) =>
        placeStones({
          outer: component.outer,
          holes: component.holes,
          sizes: nonZeroSizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: settings.gapBasis,
          step: variantStep,
          seed: variantSeed,
          refine: optimizationLevel !== 'quick' || v === 0,
          ratios: activeEngineRatios,
        }),
      );
      if (components.length > 1) {
        candidate = deduplicateMultiComponentStones(candidate, nonZeroSizes, settings.gap, settings.gapBasis);
      }
      candidate = applyDensityThinning(candidate, settings.density ?? 100, variantSeed);

      if (v === 0 && initialStoneCount === undefined) {
        baselineCount = candidate.length;
      }
      if (candidate.length >= bestEngineStones.length) {
        bestEngineStones = candidate;
      }
      completedVariants = v + 1;

      if (onProgress && variantLimit > 1) {
        const mapped = mapEngineStonesToPlaced(bestEngineStones, lookup);
        const partialMetrics = computePlacementMetrics({
          shape,
          stones: mapped.stones,
          sizes,
          settings,
          countsBySize: mapped.countsBySize,
          targetRatios,
          actualRatios: computeActualRatios(mapped.countsBySize, sizes, mapped.stones.length),
          clearance: checkClearances(bestEngineStones, { stoneGap: settings.gap, holeGap: settings.gap, maxExamples: 0 }),
          boundary: checkBoundaries(shape, bestEngineStones, settings.edgeGap),
          elapsedMs: performance.now() - start,
          initialStoneCount: baselineCount,
          completedVariants,
        });
        onProgress({
          progressPercent: Math.round(((v + 1) / variantLimit) * 100),
          currentVariant: v + 1,
          totalVariants: variantLimit,
          initialStoneCount: baselineCount,
          bestStoneCount: mapped.stones.length,
          bestCoveragePercent: partialMetrics.stoneCoveragePercent,
          elapsedMs: Math.round(performance.now() - start),
          bestStones: mapped.stones,
        });
      }

      if (performance.now() - start >= timeBudgetMs) break;
      // Yield between variants so CANCEL_OPTIMIZATION can be processed in Worker.
      if (v + 1 < variantLimit) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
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
        emptySpacePercent:
          externalMetrics.emptySpacePercent ??
          Number(Math.max(0, 100 - (externalMetrics.stoneCoveragePercent ?? computedMetrics.stoneCoveragePercent)).toFixed(2)),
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
    layoutWarning: externalWarnings[0] ?? (stones.length === 0 ? 'Seçili ayarlarla taş yerleşemedi.' : undefined),
    optimizationLevel,
    ratioMode,
    warningMessage:
      settings.gapBasis === 'stone'
        ? 'Mesafe kontrolü taş çapına göredir; lazer delik çapları için çakışma güvencesi vermez.'
        : 'Mesafe kontrolü delik çapına göredir; gerçek taş çapları için çakışma güvencesi vermez.',
  };
}
