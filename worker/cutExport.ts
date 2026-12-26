import { checkClearances, type ClearanceStone } from '../engine/clearance.mjs';
import { exportCutSvg } from '../engine/svg-export.mjs';

/** Produces a cut SVG only after checking both physical and hole spacing. */
export function prepareCutExport(stones: ClearanceStone[], gap: number): string {
  if (!Array.isArray(stones) || stones.length === 0 || stones.length > 5000) {
    throw new Error('Geçersiz taş sayısı.');
  }
  if (!Number.isFinite(gap) || gap < 0 || gap > 1000) throw new Error('Geçersiz taş aralığı.');
  const clearance = checkClearances(stones, { stoneGap: gap, holeGap: gap, maxExamples: 0 });
  if (clearance.stone.violations || clearance.hole.violations) {
    throw new Error('Taş veya delik aralığı ihlali var.');
  }
  return exportCutSvg(stones, { margin: 1 });
}
