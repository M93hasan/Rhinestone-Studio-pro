import {
  createPlacementContext,
  createRng,
  diameterFor,
  shuffleInPlace,
  validateAndNormalizePolygon,
  validateGapBasis,
  validateSizes,
} from './geometry.mjs';

function buildJitteredCandidates(bounds, step, rng) {
  const nx = Math.floor(bounds.width / step) + 1;
  const ny = Math.floor(bounds.height / step) + 1;
  if (nx * ny > 200000) throw new Error('Candidate limit exceeded; increase step');
  const candidates = [];
  const jitter = step * 0.42;
  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      candidates.push({
        x: bounds.minX + ix * step + (rng() - 0.5) * 2 * jitter,
        y: bounds.minY + iy * step + (rng() - 0.5) * 2 * jitter,
      });
    }
  }
  return shuffleInPlace(candidates, rng);
}

/**
 * Doğal Karışık — Seyrek:
 * Seçili taş boylarını çapları küçültmeden, noktalar arası mesafeyi artırarak ferah biçimde dağıtır.
 */
export function placeNaturalSparse({
  outer,
  holes = [],
  sizes,
  gap,
  edgeGap = 0,
  gapBasis,
  step = 1.2,
  seed = 1,
  density = 55,
}) {
  const norm = validateAndNormalizePolygon(outer, holes);
  validateSizes(sizes);
  validateGapBasis(gapBasis);
  if (
    ![gap, edgeGap, step, seed, density].every(Number.isFinite) ||
    gap < 0 ||
    edgeGap < 0 ||
    step <= 0 ||
    density < 10 ||
    density > 100
  ) {
    throw new Error('Invalid settings');
  }

  const rng = createRng(seed * 2654435761 + 17);
  const sorted = [...sizes].sort((a, b) => diameterFor(b, gapBasis) - diameterFor(a, gapBasis));
  const avgDiam = sorted.reduce((sum, s) => sum + diameterFor(s, gapBasis), 0) / sorted.length;
  const maxDiam = diameterFor(sorted[0], gapBasis);
  const t = (100 - density) / 90;
  const extraGap = 0.35 + t * Math.max(2.6, avgDiam * 1.9);
  const cellSize = maxDiam + gap + extraGap;

  const ctx = createPlacementContext({
    outer: norm.outer,
    holes: norm.holes,
    gap,
    edgeGap,
    gapBasis,
    cellSize,
  });

  const candidates = buildJitteredCandidates(ctx.bounds, step, rng);
  const extraFn = () => extraGap;

  for (let i = 0; i < candidates.length; i++) {
    const p = candidates[i];
    const startIdx = Math.floor(rng() * sorted.length);
    for (let offset = 0; offset < sorted.length; offset++) {
      const size = sorted[(startIdx + offset) % sorted.length];
      const radius = diameterFor(size, gapBasis) / 2;
      if (!ctx.isInsideWithEdgeGap(p, radius)) continue;
      if (ctx.overlapsAny(p, radius, extraFn)) continue;
      ctx.commit(p, size);
      break;
    }
  }

  return ctx.stones;
}

/**
 * Serbest Karışım:
 * Seçili taş boylarını hiyerarşik sıra zorunluluğu olmadan, organik ve kontrollü rastgelelikte karıştırır.
 */
export function placeFreeMix({
  outer,
  holes = [],
  sizes,
  gap,
  edgeGap = 0,
  gapBasis,
  step = 1.0,
  seed = 1,
  density = 75,
}) {
  const norm = validateAndNormalizePolygon(outer, holes);
  validateSizes(sizes);
  validateGapBasis(gapBasis);
  if (
    ![gap, edgeGap, step, seed, density].every(Number.isFinite) ||
    gap < 0 ||
    edgeGap < 0 ||
    step <= 0 ||
    density < 10 ||
    density > 100
  ) {
    throw new Error('Invalid settings');
  }

  const rng = createRng(seed * 1597334677 + 31);
  const sorted = [...sizes].sort((a, b) => diameterFor(b, gapBasis) - diameterFor(a, gapBasis));
  const avgDiam = sorted.reduce((sum, s) => sum + diameterFor(s, gapBasis), 0) / sorted.length;
  const maxDiam = diameterFor(sorted[0], gapBasis);
  const t = (100 - density) / 90;
  const extraGap = t * Math.max(2.2, avgDiam * 1.6);
  const cellSize = maxDiam + gap + extraGap;

  const ctx = createPlacementContext({
    outer: norm.outer,
    holes: norm.holes,
    gap,
    edgeGap,
    gapBasis,
    cellSize,
  });

  const extraFn = () => extraGap;
  const candidates = buildJitteredCandidates(ctx.bounds, step, rng);

  for (let i = 0; i < candidates.length; i++) {
    const p = candidates[i];
    const startIdx = Math.floor(rng() * sorted.length);
    for (let offset = 0; offset < sorted.length; offset++) {
      const size = sorted[(startIdx + offset) % sorted.length];
      const radius = diameterFor(size, gapBasis) / 2;
      if (!ctx.isInsideWithEdgeGap(p, radius)) continue;
      if (ctx.overlapsAny(p, radius, extraFn)) continue;
      ctx.commit(p, size);
      break;
    }
  }

  // At high densities, run a second fine jittered pass for remaining organic pockets.
  if (density >= 70 && sorted.length > 1) {
    const fineCandidates = buildJitteredCandidates(ctx.bounds, Math.max(0.6, step * 0.7), rng);
    for (let i = 0; i < fineCandidates.length; i++) {
      const p = fineCandidates[i];
      const startIdx = Math.floor(rng() * sorted.length);
      for (let offset = 0; offset < sorted.length; offset++) {
        const size = sorted[(startIdx + offset) % sorted.length];
        const radius = diameterFor(size, gapBasis) / 2;
        if (!ctx.isInsideWithEdgeGap(p, radius)) continue;
        if (ctx.overlapsAny(p, radius, extraFn)) continue;
        ctx.commit(p, size);
        break;
      }
    }
  }

  return ctx.stones;
}
