import { describe, expect, it } from 'vitest';
import { LAYOUT_MODES, SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import { calculatePlacement } from './realPlacement';
import { parseProject, serializeProject } from './projectFile';
import type { PlacementSettings } from '../types/studio';

describe('Bilgisayara proje kaydetme', () => {
  const settings: PlacementSettings = { shapeId: 'heart', selectedSizeIds: ['ss10'], layoutMode: 'free-mix', lineSizeId: 'ss10', gap: 0.4, edgeGap: 0.8, gapBasis: 'stone', step: 1.5, seed: 1, density: 50 };
  const catalog = [...STONE_SIZE_CATALOG, { id: 'custom-1', ssCode: 'Özel', label: 'Özel taş', stoneDiameter: 3.1, holeDiameter: 3.4, colorHex: '#112233' }];
  const shape = SHAPE_PRESETS.find(item => item.id === 'heart')!;
  const result = calculatePlacement(shape, catalog.filter(item => item.id === 'ss10'), settings);
  const project = { shape, catalog, settings, result, rawDxfSource: null };

  it('farklı ölçüler aynı renkliyse ayırır ve göreli geçiş çizgisini saklar',()=>{
    const sizes=catalog.slice(0,4).map(s=>({...s,colorHex:'#cc3300'}));
    const gradientAxis={start:{x:0.12,y:0.3},end:{x:0.8,y:0.95}};
    const options: PlacementSettings={...settings,layoutMode:'density-gradient',gradientAxis,
      selectedSizeIds:sizes.map(s=>s.id),lineSizeId:sizes[0].id,density:100};
    const data={...project,catalog:sizes,settings:options,result:calculatePlacement(shape,sizes,options)};
    const loaded=parseProject(serializeProject(data));
    expect(new Set(loaded.result.stones.map(s=>s.colorHex)).size).toBe(4);
    expect(loaded.settings.gradientAxis).toEqual(gradientAxis);
    gradientAxis.end=gradientAxis.start;
    expect(()=>parseProject(serializeProject(data))).toThrow();
  });

  it.each(['natural-sparse', 'natural-mixed'])('%s menüden kalksa da eski proje konumlarını korur', mode => {
    expect(LAYOUT_MODES.map(item => item.id)).not.toContain(mode);
    const legacy = JSON.parse(serializeProject(project));
    legacy.settings.layoutMode = mode;
    const loaded = parseProject(JSON.stringify(legacy));
    expect(loaded.settings.layoutMode).toBe('free-mix');
    expect(loaded.settings.density).toBe(settings.density);
    expect(loaded.result.stones).toEqual(result.stones);
  });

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

  it('eklenen yerleşim türlerini, bölge ayarlarını ve elle düzenleme bilgisini saklar', () => {
    for (const layoutMode of ['wave-rows', 'zigzag-rows', 'mosaic', 'multi-line', 'stepped-rings', 'regional'] as const) {
      const next = {
        ...settings,
        layoutMode,
        regionSplit: 40,
        regionAxis: 'horizontal' as const,
        regionFirst: 'honeycomb' as const,
        regionSecond: 'grid' as const,
        waveAmplitude: 3,
        waveLength: 20,
        multiLineRows: 3,
      };
      const loaded = parseProject(serializeProject({ ...project, settings: next }));
      expect(loaded.settings).toMatchObject({ ...next, shapeId: 'custom-svg' });
      if (layoutMode === 'multi-line') expect(loaded.result.boundary).toBeUndefined();
    }
    expect(parseProject(serializeProject({ ...project, manualEdits: true })).manualEdits).toBe(true);
    expect(parseProject(serializeProject({ ...project, manualEdits: false })).manualEdits).toBe(false);
    expect(parseProject(serializeProject(project)).manualEdits).toBe(true);
  });

  it('mozaikte aynı çaptaki farklı renkli taşların renklerini korur', () => {
    const red = { id: 'custom-red', ssCode: 'SS10 Kırmızı', label: 'Özel', stoneDiameter: 2.8, holeDiameter: 2.8, colorHex: '#dc2626' };
    const blue = { id: 'custom-blue', ssCode: 'SS10 Mavi', label: 'Özel', stoneDiameter: 2.8, holeDiameter: 2.8, colorHex: '#2563eb' };
    const mosaicSettings: PlacementSettings = { ...settings, layoutMode: 'mosaic', selectedSizeIds: [red.id, blue.id], lineSizeId: red.id, density: 100 };
    const mosaicResult = calculatePlacement(shape, [red, blue], mosaicSettings);
    const loaded = parseProject(serializeProject({ shape, settings: mosaicSettings, catalog: [red, blue], result: mosaicResult, rawDxfSource: null }));
    expect(new Set(loaded.result.stones.map((s) => s.colorHex))).toEqual(new Set(['#dc2626', '#2563eb']));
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

