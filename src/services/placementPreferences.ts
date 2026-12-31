import { validAxis } from './gradientAxis';
import { LAYOUT_MODES, SHAPE_PRESETS } from '../data/presets';
import type { PlacementSettings, PreviewDisplayMode, StoneSizeSpec } from '../types/studio';

const KEY = 'rhinestone-placement-preferences-v1';
const DISPLAY_MODE_KEY = 'rhinestone-display-mode-v1';

/** Restores only known, bounded preferences; imported designs are saved separately. */
export function loadPlacementPreferences(fallback: PlacementSettings, catalog: StoneSizeSpec[]): PlacementSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fallback;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return fallback;
    const p = value as Record<string, unknown>;
    const ids = new Set(catalog.map((item) => item.id));
    const numbersValid = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
    const selectedSizeIds = Array.isArray(p.selectedSizeIds) && p.selectedSizeIds.length <= 100 && p.selectedSizeIds.every((id) => typeof id === 'string' && ids.has(id)) ? [...new Set(p.selectedSizeIds as string[])] : fallback.selectedSizeIds;
    const extras: Partial<PlacementSettings> = {};
    if (validAxis(p.gradientAxis)) extras.gradientAxis = p.gradientAxis;
    if (typeof p.spreadLarge === 'boolean') extras.spreadLarge = p.spreadLarge;
    const optionalNumbers: Array<[keyof PlacementSettings, number, number]> = [
      ['waveAmplitude',0,20], ['waveLength',2,100], ['multiLineRows',1,5], ['regionSplit',10,90],
      ['dispersion',0,100], ['startDensity',0,100], ['endDensity',0,100], ['diagonalAngle',-90,90], ['rowGap',0,10], ['ringGap',0,10], ['centerOffsetX',-50,50], ['centerOffsetY',-50,50], ['doubleLineOffset',0,10],
    ];
    for (const [key,min,max] of optionalNumbers) {
      if (numbersValid(p[key], min, max) && (key !== 'multiLineRows' || Number.isInteger(p[key]))) {
        Object.assign(extras, { [key]: p[key] });
      }
    }
    const choices: Array<[keyof PlacementSettings, string[]]> = [
      ['regionAxis',['vertical','horizontal']],
      ['regionFirst',['natural-mixed','grid','honeycomb']],
      ['regionThird',['natural-mixed','grid','honeycomb']],
      ['regionSecond',['natural-mixed','grid','honeycomb']],
      ['gradientDirection',['right','left','up','down']],
      ['radialDirection',['uniform','center-dense','edge-dense']],
      ['doubleLineSide',['both','left','right']],
      ['borderFillType',['natural-mixed','grid','honeycomb']],
      ['optimizationLevel',['quick','balanced','dense','maximum','ultra']],
      ['ratioMode',['strict','balanced','density','free-fill']],
    ];
    for (const [key,allowed] of choices) {
      if (typeof p[key] === 'string' && allowed.includes(p[key] as string)) Object.assign(extras, { [key]: p[key] });
      else if (fallback[key] !== undefined) Object.assign(extras, { [key]: fallback[key] });
    }
    for (const key of ['borderSizeId','fillSizeId','contourSizeId'] as const) if (typeof p[key] === 'string' && ids.has(p[key] as string)) Object.assign(extras, { [key]: p[key] });
    if (p.sizeRatios && typeof p.sizeRatios === 'object' && !Array.isArray(p.sizeRatios)) {
      const ratios: Record<string, number> = {};
      for (const [key, val] of Object.entries(p.sizeRatios as Record<string, unknown>)) {
        if (ids.has(key) && numbersValid(val, 0, 100)) ratios[key] = Math.round(val as number);
      }
      if (Object.keys(ratios).length > 0) extras.sizeRatios = ratios;
    } else if (fallback.sizeRatios) {
      extras.sizeRatios = fallback.sizeRatios;
    }
    return {
      ...extras,
      shapeId: typeof p.shapeId === 'string' && SHAPE_PRESETS.some((shape) => shape.id === p.shapeId) ? p.shapeId : fallback.shapeId,
      selectedSizeIds,
      layoutMode: LAYOUT_MODES.find((mode) => mode.available && mode.id === p.layoutMode)?.id ?? fallback.layoutMode,
      lineSizeId: typeof p.lineSizeId === 'string' && ids.has(p.lineSizeId) ? p.lineSizeId : fallback.lineSizeId,
      gap: numbersValid(p.gap, 0, 10) ? p.gap as number : fallback.gap,
      edgeGap: numbersValid(p.edgeGap, 0, 15) ? p.edgeGap as number : fallback.edgeGap,
      gapBasis: fallback.gapBasis,
      step: numbersValid(p.step, 0.5, 4) ? p.step as number : fallback.step,
      seed: numbersValid(p.seed, 1, 2147483647) && Number.isInteger(p.seed) ? p.seed as number : fallback.seed,
      lineOffset: numbersValid(p.lineOffset, -15, 15) ? p.lineOffset as number : (fallback.lineOffset ?? 0),
      density: numbersValid(p.density, 10, 100) ? p.density as number : (fallback.density ?? 100),
    };
  } catch { return fallback; }
}

export function savePlacementPreferences(value: PlacementSettings): void {
  try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* Storage may be disabled. */ }
}

export function loadDisplayModePreference(fallback: PreviewDisplayMode): PreviewDisplayMode {
  try {
    const raw = localStorage.getItem(DISPLAY_MODE_KEY);
    if (raw === 'realistic' || raw === 'technical' || raw === 'holes' || raw === 'both') {
      return raw;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function saveDisplayModePreference(mode: PreviewDisplayMode): void {
  try {
    localStorage.setItem(DISPLAY_MODE_KEY, mode);
  } catch {
    /* Storage may be disabled. */
  }
}

