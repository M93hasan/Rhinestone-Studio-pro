import { describe, expect, it } from 'vitest';
import { placeStones } from '../../engine/placement.mjs';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import { calculatePlacement } from './realPlacement';
import type { PlacementSettings } from '../types/studio';

const settings: PlacementSettings = {
  shapeId: 'ring', selectedSizeIds: ['ss6', 'ss10', 'ss16'], layoutMode: 'natural-mixed',
  gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', step: 1.5, seed: 1,
};
describe('Gerçek motor bağlantısı', () => {
  it('delikli şekil için motorun taşlarını ve taş boyu sayılarını aktarır', () => {
    const shape = SHAPE_PRESETS.find(s => s.id === 'ring')!;
    const sizes = STONE_SIZE_CATALOG.filter(s => settings.selectedSizeIds.includes(s.id));
    const expected = placeStones({outer: shape.outer, holes: shape.holes, sizes,
      gap: settings.gap, edgeGap: settings.edgeGap, gapBasis: settings.gapBasis, step: settings.step, seed: settings.seed});
    const result = calculatePlacement(shape, sizes, settings);
    expect(result.isMockPreview).toBe(false);
    expect(result.totalStones).toBeGreaterThan(0);
    expect(result.totalStones).toBe(expected.length);
    expect(result.stones.map(s => [s.x, s.y, s.sizeId])).toEqual(expected.map(s => [s.x, s.y, s.id]));
    expect(Object.values(result.countsBySize).reduce((sum, n) => sum + n, 0)).toBe(expected.length);
    expect(result.warningMessage).toMatch(/gerçek taş çapları/);
  });
});
