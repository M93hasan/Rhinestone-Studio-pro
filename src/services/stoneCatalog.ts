import {formSizes,validProfile} from './forms';
import { STONE_SIZE_CATALOG } from '../data/presets';
import type { StoneSizeSpec } from '../types/studio';

const STORAGE_KEY = 'rhinestone-stone-catalog-v1';
// Preserve the existing engine and file format, with a single editable diameter.
export const laserSize = (size: StoneSizeSpec): StoneSizeSpec => ({ ...size, holeDiameter: size.stoneDiameter });
const defaults = () => [...STONE_SIZE_CATALOG,...formSizes].map((item) => ({ ...item }));

export function validStoneSize(value: unknown): value is StoneSizeSpec {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(item.id)
    && typeof item.ssCode === 'string' && item.ssCode.trim().length > 0 && item.ssCode.length <= 40
    && typeof item.label === 'string' && item.label.length <= 80
    && typeof item.colorHex === 'string' && /^#[0-9a-f]{6}$/i.test(item.colorHex)
    && typeof item.stoneDiameter === 'number' && Number.isFinite(item.stoneDiameter) && item.stoneDiameter >= 0.1 && item.stoneDiameter <= 100
    && typeof item.holeDiameter === 'number' && Number.isFinite(item.holeDiameter) && item.holeDiameter >= 0.1 && item.holeDiameter <= 100 && validProfile(value as StoneSizeSpec);
}

export function loadStoneCatalog(): StoneSizeSpec[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 150 || !parsed.every(validStoneSize) || new Set(parsed.map((item) => item.id)).size !== parsed.length) return defaults();
    // Older catalogs are upgraded with new built-in sizes while preserving edits.
    const stored = new Map(parsed.map((item) => [item.id, item]));
    const builtins = defaults();
    const builtinIds = new Set(builtins.map((item) => item.id));
    if (builtinIds.size+parsed.filter(item=>!builtinIds.has(item.id)).length>150) return parsed.map(laserSize);
    return [...builtins.map((item) => stored.get(item.id) ?? item), ...parsed.filter((item) => !builtinIds.has(item.id))].map(laserSize);
  } catch { return defaults(); }
}

export function saveStoneCatalog(catalog: StoneSizeSpec[]): boolean {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(catalog.map(laserSize))); return true; }
  catch { return false; }
}
