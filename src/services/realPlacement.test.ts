import { describe, expect, it } from 'vitest';
import { placeStones } from '../../engine/placement.mjs';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import { calculatePlacement } from './realPlacement';
import { importSvgShape } from './svgImport';
import type { PlacementSettings } from '../types/studio';

const settings: PlacementSettings = {
  shapeId: 'ring', selectedSizeIds: ['ss6', 'ss10', 'ss16'], layoutMode: 'natural-mixed',
  gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', step: 1.5, seed: 1,
};
describe('Gerçek motor bağlantısı', () => {
  it('ayrı SVG parçalarının her ikisine de yerleşim yapar', () => {
    const shape=importSvgShape('<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100"><rect width="20" height="20"/><rect x="60" width="20" height="20"/></svg>');
    const sizes=STONE_SIZE_CATALOG.filter(s=>s.id==='ss10');
    for (const layoutMode of ['natural-mixed','grid','honeycomb','line'] as const) {
      const result=calculatePlacement(shape,sizes,{...settings,layoutMode});
      expect(result.stones.some(s=>s.x<20)).toBe(true);
      expect(result.stones.some(s=>s.x>60)).toBe(true);
      expect(result.clearance?.hole.violations).toBe(0);
    }
  });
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
    expect(result.clearance?.hole.violations).toBe(0);
    expect(result.clearance?.checkedStones).toBe(result.totalStones);
  });

  it('taş aralığı korunurken delik aralığı sorununu ayrı bildirir', () => {
    const shape = SHAPE_PRESETS.find(s => s.id === 'heart')!;
    const sizes = [{...STONE_SIZE_CATALOG[0], stoneDiameter:2, holeDiameter:4}];
    const result = calculatePlacement(shape, sizes, {...settings, gapBasis:'stone', step:1});
    expect(result.clearance?.stone.violations).toBe(0);
    expect(result.clearance!.hole.violations).toBeGreaterThan(0);
  });

  it('açık çizgiyi tek seçilen taş boyuyla doldurur', () => {
    const shape = SHAPE_PRESETS.find(s => s.id === 'open-line')!;
    const result = calculatePlacement(shape, STONE_SIZE_CATALOG.slice(0,3),
      {...settings, layoutMode:'line', lineSizeId:'ss10', gapBasis:'stone'});
    expect(result.totalStones).toBeGreaterThan(0);
    expect(result.stones.every(s => s.sizeId === 'ss10')).toBe(true);
    expect(result.clearance?.stone.violations).toBe(0);
  });

  it('kapalı şekilde dış ve iç çizgiyi izler ve taşları çakıştırmaz', () => {
    const shape = SHAPE_PRESETS.find(s => s.id === 'ring')!;
    const result = calculatePlacement(shape, STONE_SIZE_CATALOG.slice(0,3),
      {...settings, layoutMode:'line', lineSizeId:'ss10', gapBasis:'stone'});
    const distances = result.stones.map(s => Math.hypot(s.x-42,s.y-42));
    expect(distances.some(d => d < 20)).toBe(true);
    expect(distances.some(d => d > 38)).toBe(true);
    expect(result.clearance?.stone.violations).toBe(0);
  });

  it('düzenli ızgara ve bal peteği modlarını tek boyla ve delik korumasıyla hesaplar', () => {
    const shape = SHAPE_PRESETS.find(s => s.id === 'ring')!;
    const gridResult = calculatePlacement(shape, STONE_SIZE_CATALOG.slice(0,3),
      {...settings, layoutMode:'grid', lineSizeId:'ss10', gapBasis:'stone'});
    const hexResult = calculatePlacement(shape, STONE_SIZE_CATALOG.slice(0,3),
      {...settings, layoutMode:'honeycomb', lineSizeId:'ss10', gapBasis:'stone'});
    expect(gridResult.totalStones).toBeGreaterThan(0);
    expect(hexResult.totalStones).toBeGreaterThan(gridResult.totalStones);
    expect(gridResult.stones.every(s => s.sizeId === 'ss10')).toBe(true);
    expect(hexResult.stones.every(s => s.sizeId === 'ss10')).toBe(true);
    expect(gridResult.clearance?.stone.violations).toBe(0);
    expect(hexResult.clearance?.stone.violations).toBe(0);
  });
});

