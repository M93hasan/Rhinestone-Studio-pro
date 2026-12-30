import type { ProfileSpec } from '../engine/stone-profile.mjs';
import { checkClearances, type ClearanceStone } from '../engine/clearance.mjs';
import { exportCutSvg } from '../engine/svg-export.mjs';
import { exportCutDxf, type DxfExportReference } from '../engine/dxf-export.mjs';
import { MAX_CUT_EXPORT_STONES } from '../src/services/exportLimits';

/** Produces a cut SVG only after checking both physical and hole spacing. */
function validateCut(stones: ClearanceStone[], gap: number): void {
  if (!Array.isArray(stones) || stones.length === 0 || stones.length > MAX_CUT_EXPORT_STONES) {
    throw new Error(`Geçersiz taş sayısı. Kesim çıktısı en fazla ${MAX_CUT_EXPORT_STONES} taş destekler.`);
  }
  if (!Number.isFinite(gap) || gap < 0 || gap > 1000) throw new Error('Geçersiz taş aralığı.');
  const clearance = checkClearances(stones, { stoneGap: gap, holeGap: gap, maxExamples: 0 });
  if (clearance.stone.violations || clearance.hole.violations) {
    throw new Error('Taş veya delik aralığı ihlali var.');
  }
}

export function prepareCutExport(stones: ClearanceStone[], gap: number): string {
  validateCut(stones, gap);
  return exportCutSvg(stones, { margin: 1 });
}

function validateReference(value: unknown): asserts value is DxfExportReference {
  const fail = (): never => { throw new Error('Geçersiz DXF referans çizgisi.'); };
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail();
  const reference = value as Record<string, unknown>;
  let pointCount = 0;
  const point = (value: unknown) => {
    if (!value || typeof value !== 'object') fail();
    const p = value as Record<string, unknown>;
    if (typeof p.x !== 'number' || !Number.isFinite(p.x) || Math.abs(p.x) > 1e8 || typeof p.y !== 'number' || !Number.isFinite(p.y) || Math.abs(p.y) > 1e8) fail();
    if (++pointCount > 20000) fail();
  };
  const common = (item: Record<string, unknown>) => {
    if (item.layer !== undefined && (typeof item.layer !== 'string' || item.layer.length > 100 || /[\x00-\x1f]/.test(item.layer))) fail();
    // DXF 0 and 256 are BYBLOCK/BYLAYER and are valid even though no explicit colour is exported.
    if (item.colorNumber !== undefined && (!Number.isInteger(item.colorNumber) || Number(item.colorNumber) < 0 || Number(item.colorNumber) > 256)) fail();
  };
  for (const key of ['outlines', 'details', 'openPaths'] as const) {
    const items = reference[key];
    if (items === undefined) continue;
    if (!Array.isArray(items) || items.length > 5000) fail();
    for (const entry of items as unknown[]) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) fail();
      const item = entry as Record<string, unknown>;
      common(item);
      if (item.closed !== undefined && typeof item.closed !== 'boolean') fail();
      if (!Array.isArray(item.points) || item.points.length < (key === 'openPaths' || item.closed === false ? 2 : 3)) fail();
      for (const p of item.points as unknown[]) point(p);
    }
  }
  if (reference.auxMarks !== undefined) {
    if (!Array.isArray(reference.auxMarks) || reference.auxMarks.length > 5000) fail();
    for (const entry of reference.auxMarks as unknown[]) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) fail();
      const mark = entry as Record<string, unknown>;
      common(mark); point(mark.point);
      if (!['point', 'text', 'mtext'].includes(String(mark.kind))) fail();
      if (mark.kind !== 'point' && (typeof mark.text !== 'string' || mark.text.length > 1000 || /[\x00-\x09\x0b\x0c\x0e-\x1f]/.test(mark.text))) fail();
      if (mark.heightMm !== undefined && (typeof mark.heightMm !== 'number' || !Number.isFinite(mark.heightMm) || mark.heightMm <= 0 || mark.heightMm > 1e8)) fail();
      if (mark.rotationDeg !== undefined && (typeof mark.rotationDeg !== 'number' || !Number.isFinite(mark.rotationDeg))) fail();
    }
  }
}

export function prepareCutDxfExport(stones: (ClearanceStone & ProfileSpec)[], gap: number, heightMm?: number, reference?: unknown): string {
  validateCut(stones, gap);
  // A horizontal open line has zero height and is a valid DXF reference.
  if (heightMm !== undefined && (!Number.isFinite(heightMm) || heightMm < 0 || heightMm > 1e8)) {
    throw new Error('Geçersiz şekil yüksekliği.');
  }
  if (reference !== undefined) validateReference(reference);
  return exportCutDxf(stones, { heightMm, includeReference: reference !== undefined, reference });
}


