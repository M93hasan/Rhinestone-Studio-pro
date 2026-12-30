import { afterEach, describe, expect, it } from 'vitest';
import { STONE_SIZE_CATALOG } from '../data/presets';
import type { PlacementSettings } from '../types/studio';
import {
  loadDisplayModePreference,
  loadPlacementPreferences,
  saveDisplayModePreference,
  savePlacementPreferences,
} from './placementPreferences';

const initial: PlacementSettings = { shapeId: 'heart', selectedSizeIds: ['ss10'], layoutMode: 'free-mix', lineSizeId: 'ss10', gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', step: 1.5, seed: 1, density: 100, lineOffset: 0 };
afterEach(() => localStorage.clear());

describe('Yerleşim tercihleri', () => {
  it('aralık, boy ve yerleşim ayarlarını yenileme sonrası geri yükler', () => {
    const saved = { ...initial, gap: 0.7, edgeGap: 1.2, lineOffset: -1.5, layoutMode: 'grid' as const, selectedSizeIds: ['ss10', 'ss20'] };
    savePlacementPreferences(saved);
    expect(loadPlacementPreferences(initial, STONE_SIZE_CATALOG)).toEqual(saved);
  });
  it('gelişmiş yerleşim ayarlarını saklar', () => {
    const saved = { ...initial, layoutMode: 'density-gradient' as const, gradientDirection: 'left' as const, startDensity: 85, endDensity: 25, doubleLineOffset: 1.5 };
    savePlacementPreferences(saved);
    expect(loadPlacementPreferences(initial, STONE_SIZE_CATALOG)).toEqual(saved);
  });
  it('bozuk değerleri ve kaydedilmemiş özel şekli varsayılanlarla değiştirir', () => {
    localStorage.setItem('rhinestone-placement-preferences-v1', JSON.stringify({ ...initial, shapeId: 'custom-svg', gap: -20, selectedSizeIds: ['missing'] }));
    expect(loadPlacementPreferences(initial, STONE_SIZE_CATALOG)).toEqual(initial);
  });
  it('manuel taş dağılım oranlarını kalıcı olarak saklar ve hatalı oranları eler', () => {
    const saved = { ...initial, selectedSizeIds: ['ss6', 'ss10', 'ss16'], sizeRatios: { ss6: 50, ss10: 30, ss16: 20 } };
    savePlacementPreferences(saved);
    expect(loadPlacementPreferences(initial, STONE_SIZE_CATALOG).sizeRatios).toEqual({ ss6: 50, ss10: 30, ss16: 20 });

    localStorage.setItem('rhinestone-placement-preferences-v1', JSON.stringify({ ...saved, sizeRatios: { ss6: 40, missing: 25, ss10: 150 } }));
    expect(loadPlacementPreferences(initial, STONE_SIZE_CATALOG).sizeRatios).toEqual({ ss6: 40 });
  });
  it('yerleşim kalitesi, oran hassasiyeti ve görünüm modunu kalıcı olarak saklar', () => {
    const saved: PlacementSettings = {
      ...initial,
      optimizationLevel: 'maximum',
      ratioMode: 'strict',
    };
    savePlacementPreferences(saved);
    expect(loadPlacementPreferences(initial, STONE_SIZE_CATALOG)).toMatchObject({
      optimizationLevel: 'maximum',
      ratioMode: 'strict',
    });

    saveDisplayModePreference('both');
    expect(loadDisplayModePreference('realistic')).toBe('both');
  });
  it('dalga, bölgesel ve çok sıralı çizgi ayarlarını saklar ve geçersiz değerleri eler', () => {
    const saved: PlacementSettings = {
      ...initial,
      layoutMode: 'regional',
      waveAmplitude: 3.5,
      waveLength: 24,
      multiLineRows: 4,
      regionAxis: 'horizontal',
      regionSplit: 45,
      regionFirst: 'honeycomb',
      regionSecond: 'natural-mixed',
    };
    savePlacementPreferences(saved);
    expect(loadPlacementPreferences(initial, STONE_SIZE_CATALOG)).toMatchObject({
      layoutMode: 'regional',
      waveAmplitude: 3.5,
      waveLength: 24,
      multiLineRows: 4,
      regionAxis: 'horizontal',
      regionSplit: 45,
      regionFirst: 'honeycomb',
      regionSecond: 'natural-mixed',
    });

    localStorage.setItem(
      'rhinestone-placement-preferences-v1',
      JSON.stringify({ ...saved, multiLineRows: 2.5, regionSplit: 99, waveAmplitude: 40 }),
    );
    const cleaned = loadPlacementPreferences(initial, STONE_SIZE_CATALOG);
    expect(cleaned.multiLineRows).toBeUndefined();
    expect(cleaned.regionSplit).toBeUndefined();
    expect(cleaned.waveAmplitude).toBeUndefined();
  });
});

