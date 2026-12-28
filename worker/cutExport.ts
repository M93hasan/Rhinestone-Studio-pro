import { checkClearances, type ClearanceStone } from '../engine/clearance.mjs';
import { exportCutSvg } from '../engine/svg-export.mjs';
import { exportCutDxf } from '../engine/dxf-export.mjs';

/** Produces a cut SVG only after checking both physical and hole spacing. */
function validateCut(stones: ClearanceStone[], gap: number): void {
  if (!Array.isArray(stones) || stones.length === 0 || stones.length > 5000) {
    throw new Error('Geçersiz taş sayısı.');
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

export function prepareCutDxfExport(stones: ClearanceStone[], gap: number, heightMm?: number): string {
  validateCut(stones, gap);
  if (heightMm !== undefined && (!Number.isFinite(heightMm) || heightMm <= 0 || heightMm > 1e8)) {
    throw new Error('Geçersiz şekil yüksekliği.');
  }
  return exportCutDxf(stones, { heightMm });
}

