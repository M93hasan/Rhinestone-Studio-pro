import { placeContourStones } from './contour-placement.mjs';
import { placeStones } from './placement.mjs';
import {
  createPlacementContext,
  diameterFor,
  validateAndNormalizePolygon,
  validateGapBasis,
  validateSize,
  validateSizes,
} from './geometry.mjs';

/**
 * Kenar ve İç Dolgu:
 * Önce dış sınır ve iç boşlukların çevresine kenar sırası yerleştirir,
 * ardından kalan iç alanı seçilen dolgu türüyle ('natural-mixed' | 'grid' | 'honeycomb')
 * kenar taşlarıyla çakışmadan doldurur.
 */
export function placeBorderAndFill({
  outer,
  holes = [],
  borderSize,
  tagContour = false,
  fillType = 'natural-mixed',
  fillSizes,
  fillSize,
  gap,
  edgeGap = 0,
  gapBasis,
  step = 1.2,
  seed = 1,
  ratios = undefined,
}) {
  const norm = validateAndNormalizePolygon(outer, holes);
  validateSize(borderSize);
  validateGapBasis(gapBasis);
  if (!['natural-mixed', 'grid', 'honeycomb'].includes(fillType)) {
    throw new Error('Invalid border fill type');
  }
  if (![gap, edgeGap, step, seed].every(Number.isFinite) || gap < 0 || edgeGap < 0 || step <= 0) {
    throw new Error('Invalid settings');
  }

  const borderStones = placeContourStones({
    outer: norm.outer,
    holes: norm.holes,
    size: borderSize,
    gap,
    edgeGap,
    gapBasis,
    rings: 1,
  });

  if (tagContour) for (const stone of borderStones) stone.contour = true;
  if (fillType === 'natural-mixed') {
    const activeFillSizes = fillSizes && fillSizes.length > 0 ? fillSizes : [borderSize];
    validateSizes(activeFillSizes);
    const fillStones = placeStones({
      outer: norm.outer,
      holes: norm.holes,
      sizes: activeFillSizes,
      gap,
      edgeGap,
      gapBasis,
      step,
      seed,
      existingStones: borderStones,
      ratios,
    });
    return [...borderStones, ...fillStones];
  }

  const activeFillSize = fillSize ?? borderSize;
  validateSize(activeFillSize);
  const fillDiam = diameterFor(activeFillSize, gapBasis);
  const borderDiam = diameterFor(borderSize, gapBasis);
  const pitch = fillDiam + gap;
  const dx = pitch;
  const dy = fillType === 'honeycomb' ? pitch * (Math.sqrt(3) / 2) : pitch;
  const radius = fillDiam / 2;

  // Evaluate all 4 symmetric lattice phases against boundary AND borderStones,
  // keeping the phase that fits the most valid interior stones.
  let bestFill = [];
  const baseCellSize = Math.max(fillDiam, borderDiam) + gap;

  const evalLatticePhase = (xPhase, yPhase) => {
    const ctx = createPlacementContext({
      outer: norm.outer,
      holes: norm.holes,
      gap,
      edgeGap,
      gapBasis,
      cellSize: baseCellSize,
    });
    for (const bs of borderStones) {
      ctx.commit(bs, bs);
    }

    const req = radius + edgeGap;
    const usableMinX = ctx.bounds.minX + req;
    const usableMaxX = ctx.bounds.maxX - req;
    const usableMinY = ctx.bounds.minY + req;
    const usableMaxY = ctx.bounds.maxY - req;
    if (usableMaxX - usableMinX < -1e-9 || usableMaxY - usableMinY < -1e-9) return [];

    const maxCols = Math.floor((Math.max(0, usableMaxX - usableMinX) + 1e-9) / dx) + 2;
    const maxRows = Math.floor((Math.max(0, usableMaxY - usableMinY) + 1e-9) / dy) + 2;
    if (maxCols * maxRows > 200000) throw new Error('Candidate limit exceeded');

    const centerX = (ctx.bounds.minX + ctx.bounds.maxX) / 2;
    const centerY = (ctx.bounds.minY + ctx.bounds.maxY) / 2;
    const startRow = Math.ceil((usableMinY - 1e-9 - (centerY + yPhase)) / dy);
    const endRow = Math.floor((usableMaxY + 1e-9 - (centerY + yPhase)) / dy);
    const candidateStones = [];

    for (let row = startRow; row <= endRow; row++) {
      const y = centerY + yPhase + row * dy;
      const shift = fillType === 'honeycomb' && Math.abs(row % 2) === 1 ? dx / 2 : 0;
      const baseX = centerX + xPhase + shift;
      const startCol = Math.ceil((usableMinX - 1e-9 - baseX) / dx);
      const endCol = Math.floor((usableMaxX + 1e-9 - baseX) / dx);
      for (let col = startCol; col <= endCol; col++) {
        const pt = { x: baseX + col * dx, y };
        if (!ctx.isInsideWithEdgeGap(pt, radius)) continue;
        if (ctx.overlapsAny(pt, radius)) continue;
        candidateStones.push({
          x: pt.x,
          y: pt.y,
          id: activeFillSize.id,
          stoneDiameter: activeFillSize.stoneDiameter,
          holeDiameter: activeFillSize.holeDiameter,
        });
      }
    }
    return candidateStones;
  };

  for (const xPhase of [0, dx / 2]) {
    for (const yPhase of [0, dy / 2]) {
      const candidate = evalLatticePhase(xPhase, yPhase);
      if (candidate.length > bestFill.length) bestFill = candidate;
    }
  }

  return [...borderStones, ...bestFill];
}
