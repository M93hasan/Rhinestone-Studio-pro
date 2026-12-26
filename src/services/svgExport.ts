import { exportCutSvg } from '../../engine/svg-export.mjs';
import type { PlacedStone } from '../types/studio';

export interface CutSvgExportResult {
  svgText: string;
  filename: string;
  holeCount: number;
}

function slugifyTurkish(name: string): string {
  const map: Record<string, string> = {
    ç: 'c',
    ğ: 'g',
    ı: 'i',
    ö: 'o',
    ş: 's',
    ü: 'u',
    Ç: 'c',
    Ğ: 'g',
    İ: 'i',
    Ö: 'o',
    Ş: 's',
    Ü: 'u',
  };
  return (
    name
      .replace(/[çğıöşüÇĞİÖŞÜ]/g, (ch) => map[ch] ?? ch)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'tasarim'
  );
}

export function cutSvgFilename(shapeName: string): string {
  return `${slugifyTurkish(shapeName)}-delikler.svg`;
}

export function buildCutSvgExport(
  stones: PlacedStone[],
  shapeName: string,
  marginMm = 1,
): CutSvgExportResult {
  const svgText = exportCutSvg(
    stones.map((s) => ({ x: s.x, y: s.y, holeDiameter: s.holeDiameter })),
    { margin: marginMm },
  );
  return {
    svgText,
    filename: cutSvgFilename(shapeName),
    holeCount: stones.length,
  };
}

