import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import { registerExternalOptimizer, runNaturalMixedOptimization } from './optimizerBridge';
import type { PlacementSettings } from '../types/studio';

afterEach(() => {
  registerExternalOptimizer(null);
});

describe('Harici optimizePlacement API köprüsü', () => {
  it('Agent 1 sözleşmesine uygun girdi/seçenek gönderir ve gerçek ilerleme ile sonucu aktarır', async () => {
    const heart = SHAPE_PRESETS.find((s) => s.id === 'heart')!;
    const sizes = STONE_SIZE_CATALOG.filter((s) => ['ss10', 'ss16', 'ss20'].includes(s.id));
    const settings: PlacementSettings = {
      shapeId: 'heart',
      selectedSizeIds: ['ss10', 'ss16', 'ss20'],
      layoutMode: 'natural-mixed',
      gap: 0.4,
      edgeGap: 0,
      gapBasis: 'hole',
      step: 1.25,
      seed: 1,
      sizeRatios: { ss10: 43, ss16: 43, ss20: 14 },
      optimizationLevel: 'maximum',
      ratioMode: 'balanced',
      density: 100,
    };

    const progressSpy = vi.fn();
    registerExternalOptimizer((input, options) => {
      expect(input.outer).toEqual(heart.outer);
      expect(input.holes).toEqual(heart.holes);
      expect(input.gap).toBe(0.4);
      expect(input.edgeGap).toBe(0);
      expect(input.gapBasis).toBe('hole');
      expect(input.step).toBe(1.25);
      expect(input.seed).toBe(1);
      expect(input.ratios).toEqual({ ss10: 43, ss16: 43, ss20: 14 });
      expect(options?.optimizationLevel).toBe('maximum');
      expect(options?.ratioMode).toBe('balanced');
      expect(typeof options?.onProgress).toBe('function');
      expect(typeof options?.shouldCancel).toBe('function');

      options?.onProgress?.({
        progressPercent: 72,
        currentVariant: 14,
        totalVariants: 20,
        initialStoneCount: 89,
        bestStoneCount: 138,
        bestCoveragePercent: 59.1,
        elapsedMs: 8400,
      });

      return {
        stones: [
          { x: 32, y: 30, id: 'ss10', stoneDiameter: 2.8, holeDiameter: 3.0 },
          { x: 37, y: 30, id: 'ss16', stoneDiameter: 4.0, holeDiameter: 4.2 },
          { x: 43, y: 30, id: 'ss20', stoneDiameter: 4.8, holeDiameter: 5.0 },
        ],
        metrics: {
          totalStones: 3,
          initialStoneCount: 2,
          addedStones: 1,
          stoneCoveragePercent: 1.5,
          holeCoveragePercent: 1.7,
          emptySpacePercent: 98.5,
          minimumStoneGap: 0.4,
          minimumHoleGap: 0.4,
          collisionCount: 0,
          boundaryViolationCount: 0,
          targetRatios: { ss10: 43, ss16: 43, ss20: 14 },
          actualRatios: { ss10: 33.33, ss16: 33.33, ss20: 33.33 },
          elapsedMs: 8500,
          completedVariants: 20,
        },
        valid: true,
        warnings: [],
      };
    });

    const result = await runNaturalMixedOptimization({
      shape: heart,
      sizes,
      settings,
      optimizationLevel: 'maximum',
      ratioMode: 'balanced',
      initialStoneCount: 2,
      onProgress: progressSpy,
    });

    expect(progressSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        progressPercent: 72,
        currentVariant: 14,
        totalVariants: 20,
        bestStoneCount: 138,
      }),
    );
    expect(result.totalStones).toBe(3);
    expect(result.metrics?.addedStones).toBe(1);
    expect(result.metrics?.completedVariants).toBe(20);
    expect(result.valid).toBe(true);
  });

  it('%0 oran verilen taşları optimizePlacement girdisinden çıkarır', async () => {
    const heart = SHAPE_PRESETS.find((s) => s.id === 'heart')!;
    const sizes = STONE_SIZE_CATALOG.filter((s) => ['ss10', 'ss16', 'ss20'].includes(s.id));
    let receivedSizeIds: string[] = [];

    registerExternalOptimizer((input) => {
      receivedSizeIds = input.sizes.map((s) => s.id);
      return {
        stones: [{ x: 35, y: 30, id: 'ss10', stoneDiameter: 2.8, holeDiameter: 3.0 }],
        metrics: {
          totalStones: 1,
          initialStoneCount: 1,
          addedStones: 0,
          stoneCoveragePercent: 0.3,
          holeCoveragePercent: 0.3,
          emptySpacePercent: 99.7,
          minimumStoneGap: null,
          minimumHoleGap: null,
          collisionCount: 0,
          boundaryViolationCount: 0,
          targetRatios: { ss10: 100, ss16: 0, ss20: 0 },
          actualRatios: { ss10: 100, ss16: 0, ss20: 0 },
          elapsedMs: 10,
          completedVariants: 1,
        },
        valid: true,
        warnings: [],
      };
    });

    await runNaturalMixedOptimization({
      shape: heart,
      sizes,
      settings: {
        shapeId: 'heart',
        selectedSizeIds: ['ss10', 'ss16', 'ss20'],
        layoutMode: 'natural-mixed',
        gap: 0.4,
        edgeGap: 0.8,
        gapBasis: 'hole',
        step: 1.5,
        seed: 1,
        sizeRatios: { ss10: 100, ss16: 0, ss20: 0 },
      },
      optimizationLevel: 'dense',
      ratioMode: 'free-fill',
    });

    expect(receivedSizeIds).toEqual(['ss10']);
  });
});

it('gerçek motor ile kalpte en az 140 taş ve son geçerli önizlemeyi döndürür', async () => {
  const selectedSizeIds = ['ss10', 'ss16', 'ss20'];
  const snapshots: number[] = [];
  const result = await runNaturalMixedOptimization({
    shape: SHAPE_PRESETS.find(s => s.id === 'heart')!,
    sizes: STONE_SIZE_CATALOG.filter(s => selectedSizeIds.includes(s.id)),
    settings: {
      shapeId: 'heart', layoutMode: 'natural-mixed', selectedSizeIds,
      gapBasis: 'hole', gap: 0.4, edgeGap: 0, density: 100, step: 1.25, seed: 1,
      sizeRatios: { ss10: 43, ss16: 43, ss20: 14 },
    },
    optimizationLevel: 'dense', ratioMode: 'balanced', maxVariants: 3, timeBudgetMs: 25000,
    onProgress: p => snapshots.push(p.bestStones?.length ?? 0),
  });
  expect(result.valid).toBe(true);
  expect(result.totalStones).toBeGreaterThanOrEqual(140);
  expect(result.metrics?.minimumHoleGap).toBeGreaterThanOrEqual(0.4);
  expect(result.metrics?.stoneCoveragePercent).toBeGreaterThanOrEqual(59.9);
  expect(snapshots.at(-1)).toBe(result.totalStones);
}, 30000);
