import { describe, expect, it } from 'vitest';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import { calculatePlacement } from './realPlacement';
import { parseProject, serializeProject } from './projectFile';
import type { PlacementSettings } from '../types/studio';

describe('Bilgisayara proje kaydetme', () => {
  const settings: PlacementSettings = { shapeId: 'heart', selectedSizeIds: ['ss10'], layoutMode: 'natural-mixed', lineSizeId: 'ss10', gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', step: 1.5, seed: 1, density: 50 };
  const catalog = [...STONE_SIZE_CATALOG, { id: 'custom-1', ssCode: 'Özel', label: 'Özel taş', stoneDiameter: 3.1, holeDiameter: 3.4, colorHex: '#112233' }];
  const shape = SHAPE_PRESETS.find(item => item.id === 'heart')!;
  const result = calculatePlacement(shape, catalog.filter(item => item.id === 'ss10'), settings);
  const project = { shape, catalog, settings, result, rawDxfSource: null };

  it('şekli, ayarları, özel taşları ve gerçek taş konumlarını geri yükler', () => {
    const loaded = parseProject(serializeProject(project));
    expect(loaded.shape.outer).toEqual(shape.outer);
    expect(loaded.catalog).toEqual(catalog);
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

  it('eklenen yerleşim türlerini ve bölge ayarlarını proje dosyasında saklar', () => {
    for (const layoutMode of ['wave-rows','zigzag-rows','mosaic','multi-line','stepped-rings','regional'] as const) {
      const next = {...settings,layoutMode,regionSplit:40,regionAxis:'horizontal' as const,regionFirst:'honeycomb' as const,regionSecond:'grid' as const,waveAmplitude:3,waveLength:20,multiLineRows:3};
      expect(parseProject(serializeProject({...project,settings:next})).settings).toMatchObject({...next,shapeId:'custom-svg'});
    }
  });
  it('elle düzenleme bilgisini saklar ve eski proje dosyalarını korumalı açar', () => {
    expect(parseProject(serializeProject({...project,manualEdits:true})).manualEdits).toBe(true);
    expect(parseProject(serializeProject({...project,manualEdits:false})).manualEdits).toBe(false);
    expect(parseProject(serializeProject(project)).manualEdits).toBe(true);
  });
  it('bozuk veriyi ve geçersiz taş konumlarını reddeder', () => {
    expect(() => parseProject('{')).toThrow();
    const value = JSON.parse(serializeProject(project));
    value.result.stones[0].x = 'hatalı';
    expect(() => parseProject(JSON.stringify(value))).toThrow();
    value.result.stones[0].x = 0;
    value.settings.selectedSizeIds = ['olmayan-tas'];
    expect(() => parseProject(JSON.stringify(value))).toThrow();
  });
});
