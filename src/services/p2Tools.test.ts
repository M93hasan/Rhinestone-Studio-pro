import { beforeEach, describe, expect, it } from 'vitest';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import {
  calculateCostSummary,
  grossToUnitPrice,
  loadCostConfig,
  saveCostConfig,
  unitToGrossPrice,
} from './costCalculator';
import { generateShoeGradingBatch, mirrorShapeAndStones, scaleShapeForEuSize } from './footwearTools';
import { loadLocalMockup, saveLocalMockup } from './productMockup';
import type { PlacementSettings } from '../types/studio';

describe('P2 Ayakkabıcılık, Mockup ve Maliyet Araçları', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('ürün görselini yalnızca yerel cihazda saklar ve geri okur', () => {
    const saved = saveLocalMockup({
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      fileName: 'ayakkabi.png',
      visible: true,
      opacity: 70,
      scalePct: 110,
      offsetXMm: 5,
      offsetYMm: -3,
      rotationDeg: 15,
    });
    expect(saved).toBe(true);
    const loaded = loadLocalMockup();
    expect(loaded?.fileName).toBe('ayakkabi.png');
    expect(loaded?.opacity).toBe(70);
    expect(loaded?.rotationDeg).toBe(15);

    saveLocalMockup(null);
    expect(loadLocalMockup()).toBeNull();
  });

  it('birim/gros fiyat, fire oranı ve sipariş adedine göre taş maliyetini hesaplar', () => {
    expect(unitToGrossPrice(0.5)).toBe(72);
    expect(grossToUnitPrice(144)).toBe(1);

    const config = {
      currency: 'TRY' as const,
      wastagePercent: 10,
      orderQuantity: 2,
      unitPrices: { ss10: 0.5, ss16: 1.0 },
    };
    saveCostConfig(config);
    expect(loadCostConfig().orderQuantity).toBe(2);

    const summary = calculateCostSummary(
      STONE_SIZE_CATALOG.filter((s) => s.id === 'ss10' || s.id === 'ss16'),
      { ss10: 100, ss16: 50 },
      config,
    );
    // ss10: 100 * 2 * 1.1 = 220 * 0.5 = 110
    // ss16: 50 * 2 * 1.1 = 110 * 1.0 = 110
    expect(summary.totalBaseStones).toBe(300);
    expect(summary.totalWithWastage).toBe(330);
    expect(summary.grandTotalCost).toBe(220);
  });

  it('sağ-sol ayakkabı çifti aynalaması ve EU numara serileme toplu üretimi yapar', () => {
    const shape = SHAPE_PRESETS.find((s) => s.id === 'heart')!;
    const settings: PlacementSettings = {
      shapeId: 'heart',
      selectedSizeIds: ['ss10'],
      layoutMode: 'grid',
      gap: 0.4,
      edgeGap: 0.8,
      gapBasis: 'stone',
      step: 1.5,
      seed: 1,
    };

    const larger = scaleShapeForEuSize(shape, 37, 40);
    expect(larger.widthMm).toBeGreaterThan(shape.widthMm);

    const batch = generateShoeGradingBatch({
      shape,
      sizes: STONE_SIZE_CATALOG.filter((s) => s.id === 'ss10'),
      settings,
      baseEuSize: 37,
      minEuSize: 37,
      maxEuSize: 38,
      includePairMirror: true,
    });
    expect(batch.length).toBe(4); // 37 Sol, 37 Sağ, 38 Sol, 38 Sağ
    expect(batch[0].side).toBe('left');
    expect(batch[1].side).toBe('right');
    expect(batch[0].result.totalStones).toBe(batch[1].result.totalStones);
    expect(batch[2].result.totalStones).toBeGreaterThanOrEqual(batch[0].result.totalStones);

    const mirrored = mirrorShapeAndStones(shape, batch[0].result.stones);
    expect(mirrored.stones.length).toBe(batch[0].result.stones.length);
  });
});
