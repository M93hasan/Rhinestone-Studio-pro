import { describe, expect, it } from 'vitest';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import {
  computeMaxRatioDeviation,
  computeMinimumGaps,
  computePlacementMetrics,
  computeShapeArea,
  isRatioWithinTolerance,
} from './placementMetrics';
import { calculatePlacement } from './realPlacement';
import type { PlacementSettings } from '../types/studio';

describe('Yerleşim metrikleri ve oran toleransları', () => {
  it('şekil alanını ve iç boşluk farkını doğru hesaplar', () => {
    const square = {
      id: 'sq',
      name: 'Kare',
      description: '',
      hasHoles: true,
      outer: [
        { x: 0, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 20 },
        { x: 0, y: 20 },
      ],
      holes: [
        [
          { x: 5, y: 5 },
          { x: 15, y: 5 },
          { x: 15, y: 15 },
          { x: 5, y: 15 },
        ],
      ],
      widthMm: 20,
      heightMm: 20,
    };
    expect(computeShapeArea(square)).toBeCloseTo(300, 6);
  });

  it('taş ve delik arası minimum mesafeyi hesaplar', () => {
    const gaps = computeMinimumGaps([
      { x: 0, y: 0, stoneDiameter: 2.8, holeDiameter: 3.0 },
      { x: 3.4, y: 0, stoneDiameter: 2.8, holeDiameter: 3.0 },
      { x: 10, y: 0, stoneDiameter: 2.8, holeDiameter: 3.0 },
    ]);
    expect(gaps.minimumStoneGap).toBeCloseTo(0.6, 3);
    expect(gaps.minimumHoleGap).toBeCloseTo(0.4, 3);
  });

  it('gerçek yerleşim sonucunda tüm doluluk ve ihlal metriklerini üretir', () => {
    const heart = SHAPE_PRESETS.find((s) => s.id === 'heart')!;
    const sizes = STONE_SIZE_CATALOG.filter((s) => ['ss10', 'ss16', 'ss20'].includes(s.id));
    const settings: PlacementSettings = {
      shapeId: 'heart',
      selectedSizeIds: ['ss10', 'ss16', 'ss20'],
      layoutMode: 'natural-mixed',
      gap: 0.4,
      edgeGap: 0.8,
      gapBasis: 'hole',
      step: 1.5,
      seed: 1,
      sizeRatios: { ss10: 43, ss16: 43, ss20: 14 },
      optimizationLevel: 'dense',
      ratioMode: 'balanced',
    };
    const result = calculatePlacement(heart, sizes, settings);
    expect(result.metrics).toBeDefined();
    expect(result.metrics!.totalStones).toBe(result.totalStones);
    expect(result.metrics!.stoneCoveragePercent).toBeGreaterThan(20);
    expect(result.metrics!.holeCoveragePercent).toBeGreaterThan(result.metrics!.stoneCoveragePercent);
    expect(result.metrics!.emptySpacePercent).toBeCloseTo(100 - result.metrics!.stoneCoveragePercent, 2);
    expect(result.metrics!.minimumHoleGap).toBeGreaterThanOrEqual(0.399);
    expect(result.metrics!.collisionCount).toBe(0);
    expect(result.metrics!.boundaryViolationCount).toBe(0);

    const recomputed = computePlacementMetrics({
      shape: heart,
      stones: result.stones,
      sizes,
      settings,
      countsBySize: result.countsBySize,
      targetRatios: result.targetRatios,
      actualRatios: result.actualRatios!,
      clearance: result.clearance!,
      boundary: result.boundary,
      elapsedMs: result.elapsedMs,
      initialStoneCount: 50,
      completedVariants: 4,
    });
    expect(recomputed.addedStones).toBe(result.totalStones - 50);
    expect(recomputed.completedVariants).toBe(4);
  });

  it('oran hassasiyeti modlarına göre toleransı doğru kontrol eder', () => {
    expect(isRatioWithinTolerance(43, 42.86, 'strict', 140)).toBe(true);
    expect(isRatioWithinTolerance(43, 40.5, 'strict', 140)).toBe(false);
    expect(isRatioWithinTolerance(43, 41.2, 'balanced', 100)).toBe(true);
    expect(isRatioWithinTolerance(43, 40.5, 'balanced', 100)).toBe(false);
    expect(isRatioWithinTolerance(43, 38.2, 'density', 100)).toBe(true);
    expect(isRatioWithinTolerance(43, 37.5, 'density', 100)).toBe(false);
    expect(computeMaxRatioDeviation({ ss10: 43, ss20: 14 }, { ss10: 42.86, ss20: 14.29 }, ['ss10', 'ss20'])).toBeCloseTo(
      0.29,
      2,
    );
  });
});
