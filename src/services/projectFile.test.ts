import { describe, expect, it } from 'vitest';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import { calculatePlacement } from './realPlacement';
import { parseProject, serializeProject } from './projectFile';
import type { PlacementSettings } from '../types/studio';

describe('Bilgisayara proje kaydetme', () => {
  const settings: PlacementSettings = { shapeId: 'heart', selectedSizeIds: ['ss10'], layoutMode: 'natural-mixed', lineSizeId: 'ss10', gap: 0.4, edgeGap: 0.8, gapBasis: 'stone', step: 1.5, seed: 1, density: 50 };
  const catalog = [...STONE_SIZE_CATALOG, { id: 'custom-1', ssCode: 'Özel', label: 'Özel taş', stoneDiameter: 3.1, holeDiameter: 3.4, colorHex: '#112233' }];
  const shape = SHAPE_PRESETS.find(item => item.id === 'heart')!;
  const result = calculatePlacement(shape, catalog.filter(item => item.id === 'ss10'), settings);
  const project = { shape, catalog, settings, result, rawDxfSource: null };

  it('şekli, ayarları, özel taşları ve gerçek taş konumlarını geri yükler', () => {
    const loaded = parseProject(serializeProject(project));
    expect(loaded.shape.outer).toEqual(shape.outer);
    expect(loaded.catalog).toEqual(catalog.map(s => ({ ...s, holeDiameter:s.stoneDiameter })));
    expect(loaded.settings.density).toBe(50);
    expect(loaded.result.stones).toEqual(result.stones);
    expect(loaded.result.clearance).toEqual(result.clearance);
    expect(loaded.result.boundary).toEqual(result.boundary);
  });

  it('yeni yerleşim türlerinin ayarlarını ve çift çizgiyi korur', () => {
    const gradient = { ...settings, layoutMode: 'density-gradient' as const, gradientDirection: 'left' as const, startDensity: 80, endDensity: 20 };
    expect(parseProject(serializeProject({ ...project, settings: gradient })).settings).toMatchObject({ ...gradient, shapeId: 'custom-svg' });
    const line = { ...settings, layoutMode: 'double-line' as const, doubleLineOffset: 1.5, doubleLineSide: 'left' as const };
    const loaded = parseProject(serializeProject({ ...project, settings: line }));
    expect(loaded.settings).toMatchObject({ ...line, shapeId: 'custom-svg' });
    expect(loaded.result.boundary).toBeUndefined();
  });

  it('bozuk veriyi ve geçersiz taş konumlarını reddeder', () => {
    expect(() => parseProject('{')).toThrow();
    const value = JSON.parse(serializeProject(project));
    value.result.stones[0].x = 'hatalı';
    expect(() => parseProject(JSON.stringify(value))).toThrow();
    value.result.stones[0].x = 0;
    value.settings.selectedSizeIds = ['olmayan-tas'];
    expect(() => parseProject(JSON.stringify(value))).toThrow();
    const badRatio = JSON.parse(serializeProject(project));
    badRatio.settings.sizeRatios = { ss10: 140 };
    expect(() => parseProject(JSON.stringify(badRatio))).toThrow();
  });

  it('proje dosyasında manuel taş dağılım oranlarını ve gerçek oranları korur', () => {
    const withRatios: PlacementSettings = { ...settings, sizeRatios: { ss10: 100 } };
    const loaded = parseProject(serializeProject({ ...project, settings: withRatios }));
    expect(loaded.settings.sizeRatios).toEqual({ ss10: 100 });
    expect(loaded.result.actualRatios?.ss10).toBe(100);
  });

  it('yerleşim kalitesi, oran hassasiyeti ve görünüm modunu saklar ve eski dosyalarla uyumludur', () => {
    const enhanced: PlacementSettings = { ...settings, optimizationLevel: 'ultra', ratioMode: 'density' };
    const loaded = parseProject(serializeProject({ ...project, settings: enhanced, displayMode: 'technical' }));
    expect(loaded.settings.optimizationLevel).toBe('ultra');
    expect(loaded.settings.ratioMode).toBe('density');
    expect(loaded.displayMode).toBe('technical');
    expect(loaded.result.metrics?.stoneCoveragePercent).toBeGreaterThan(0);

    // Eski proje dosyası (yeni alanlar olmadan) sorunsuz açılmalı
    const legacy = JSON.parse(serializeProject(project));
    delete legacy.displayMode;
    delete legacy.settings.optimizationLevel;
    delete legacy.settings.ratioMode;
    const loadedLegacy = parseProject(JSON.stringify(legacy));
    expect(loadedLegacy.result.totalStones).toBe(result.totalStones);
    expect(loadedLegacy.result.metrics).toBeDefined();
  });
});

