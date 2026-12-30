import { checkClearances } from '../../engine/clearance.mjs';
import parseString from 'dxf/lib/parseString';
import { exportCutDxf, type DxfExportReference } from '../../engine/dxf-export.mjs';
import type { PlacedStone, ShapePreset } from '../types/studio';

export interface CutDxfExportResult {
  dxfText: string;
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

export function cutDxfFilename(shapeName: string): string {
  return `${slugifyTurkish(shapeName)}-delikler.dxf`;
}

export function shapeToDxfReference(shape: ShapePreset): DxfExportReference {
  const outlines: NonNullable<DxfExportReference['outlines']> = [
    { points: shape.outer, closed: !shape.isOpen, layer: 'PARTS' },
    ...shape.holes.map((hole) => ({ points: hole, closed: true, layer: 'PARTS' })),
    ...(shape.extraComponents ?? []).flatMap((c) => [
      { points: c.outer, closed: true, layer: c.layer ?? 'PARTS', colorNumber: c.colorNumber },
      ...c.holes.map((hole) => ({ points: hole, closed: true, layer: c.layer ?? 'PARTS' })),
    ]),
  ];
  const details = (shape.detailContours ?? []).map((d) => ({
    points: d.points,
    layer: d.layer ?? 'DETAILS',
    colorNumber: d.colorNumber,
  }));
  const openPaths = (shape.openPaths ?? []).map((p) => ({
    points: p.points,
    layer: p.layer ?? 'MARKS',
    colorNumber: p.colorNumber,
  }));
  const auxMarks = shape.auxMarks ?? [];
  return { outlines, details, openPaths, auxMarks };
}

export function buildCutDxfExport(
  stones: PlacedStone[],
  shapeName: string,
  options?: { heightMm?: number; includeReference?: boolean; shape?: ShapePreset; gap?: number },
): CutDxfExportResult {
  if (stones.length === 0 || stones.length > 20000) throw new Error('Geçersiz taş sayısı.');
  const gap = options?.gap ?? 0;
  const clearance = checkClearances(stones, { stoneGap: gap, holeGap: gap, maxExamples: 0 });
  if (clearance.stone.violations || clearance.hole.violations) throw new Error('Taş veya delik aralığı ihlali var.');
  const reference = options?.includeReference && options.shape ? shapeToDxfReference(options.shape) : undefined;
  const dxfText = exportCutDxf(
    stones.map((s) => ({ angle:s.angle,form:s.form,width:s.width,height:s.height,x: s.x, y: s.y, holeDiameter: s.holeDiameter })),
    {
      heightMm: options?.heightMm ?? options?.shape?.heightMm,
      includeReference: Boolean(reference),
      reference,
    },
  );

  // M93hasan/nesting doğrulama politikası: üretilen DXF'in milimetre birimini ve
  // delik sayısını dxf ayrıştırıcısı ile geri-oku (round-trip) kontrolünden geçir.
  const parsed = parseString(dxfText) as {
    header?: { insUnits?: number };
    entities?: Array<{ type: string; layer?: string; r?: number }>;
  };
  if (parsed.header?.insUnits !== 4) {
    throw new Error('Üretilen DXF dosyası milimetre birimini ($INSUNITS=4) kaybetti.');
  }
  const cuts = (parsed.entities ?? []).filter((e) => (e.type === 'CIRCLE'||e.type==='LWPOLYLINE') && e.layer === 'HOLES');
  if (cuts.length !== stones.length) {
    throw new Error('Üretilen DXF dosyasındaki delik sayısı yerleşimle uyuşmuyor.');
  }

  return {
    dxfText,
    filename: cutDxfFilename(shapeName),
    holeCount: stones.length,
  };
}
