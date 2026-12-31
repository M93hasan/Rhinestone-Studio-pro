import { beforeEach, describe, expect, it } from 'vitest';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import { calculatePlacement } from './realPlacement';
import { clearAutosaveDraft, loadAutosaveDraft, saveAutosaveDraft } from './autosave';
import type { PlacementSettings } from '../types/studio';

describe('Yerel otomatik kayıt ve kurtarma (autosave)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('projeyi yerel depoya kaydeder, geri yükler ve temizler', () => {
    const shape = SHAPE_PRESETS.find((s) => s.id === 'heart')!;
    const settings: PlacementSettings = {
      shapeId: 'heart',
      selectedSizeIds: ['ss10'],
      layoutMode: 'free-mix',
      gap: 0.4,
      edgeGap: 0.8,
      gapBasis: 'stone',
      step: 1.5,
      seed: 1,
      density: 80,
    };
    const result = calculatePlacement(
      shape,
      STONE_SIZE_CATALOG.filter((s) => s.id === 'ss10'),
      settings,
    );

    const saved = saveAutosaveDraft(
      {
        shape,
        settings,
        catalog: STONE_SIZE_CATALOG,
        result,
        rawDxfSource: null,
        displayMode: 'realistic',
        manualEdits: false,
      },
      '2026-12-30T12:00:00.000Z',
    );
    expect(saved).toBe(true);

    const loaded = loadAutosaveDraft();
    expect(loaded).not.toBeNull();
    expect(loaded?.savedAt).toBe('2026-12-30T12:00:00.000Z');
    expect(loaded?.result.totalStones).toBe(result.totalStones);
    expect(loaded?.settings.density).toBe(80);

    clearAutosaveDraft();
    expect(loadAutosaveDraft()).toBeNull();
  });

  it('bozuk otomatik kayıt verisini reddeder', () => {
    localStorage.setItem('rhinestone-autosave-v1', '{invalid-json');
    expect(loadAutosaveDraft()).toBeNull();
  });
});
