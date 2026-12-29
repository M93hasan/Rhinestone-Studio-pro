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

function pickDeficitWeightedOrder(sorted, counts, totalPlaced, targetFrac, startIdx) {
  if (!targetFrac) {
    const out = [];
    for (let offset = 0; offset < sorted.length; offset++) {
      out.push(sorted[(startIdx + offset) % sorted.length]);
    }
    return out;
  }
  const active = sorted.filter((s) => (targetFrac.get(s.id) ?? 0) > 0);
  const denom = Math.max(1, totalPlaced + 1);
  return active.sort((a, b) => {
    const da = (targetFrac.get(a.id) ?? 0) - (counts[a.id] ?? 0) / denom;
    const db = (targetFrac.get(b.id) ?? 0) - (counts[b.id] ?? 0) / denom;
    if (Math.abs(db - da) > 1e-6) return db - da;
    return b.stoneDiameter - a.stoneDiameter;
  });
}

function buildTargetFrac(sorted, ratios) {
  if (ratios == null) return null;
  if (typeof ratios !== 'object' || Array.isArray(ratios)) throw new Error('Invalid ratios');
  const active = sorted.filter((s) => typeof ratios[s.id] === 'number' && Number.isFinite(ratios[s.id]) && ratios[s.id] > 0);
  if (active.length === 0) return new Map();
  const sum = active.reduce((acc, s) => acc + ratios[s.id], 0);
  return new Map(active.map((s) => [s.id, ratios[s.id] / sum]));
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
  ratios = undefined,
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
  const targetFrac = buildTargetFrac(sorted, ratios);
  if (targetFrac && targetFrac.size === 0) return [];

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
  const counts = Object.fromEntries(sorted.map((s) => [s.id, 0]));

  for (let i = 0; i < candidates.length; i++) {
    const p = candidates[i];
    const startIdx = Math.floor(rng() * sorted.length);
    const ordered = pickDeficitWeightedOrder(sorted, counts, ctx.stones.length, targetFrac, startIdx);
    for (let j = 0; j < ordered.length; j++) {
      const size = ordered[j];
      const radius = diameterFor(size, gapBasis) / 2;
      if (!ctx.isInsideWithEdgeGap(p, radius)) continue;
      if (ctx.overlapsAny(p, radius, extraFn)) continue;
      ctx.commit(p, size);
      counts[size.id]++;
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
  ratios = undefined,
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
  const targetFrac = buildTargetFrac(sorted, ratios);
  if (targetFrac && targetFrac.size === 0) return [];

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
  const counts = Object.fromEntries(sorted.map((s) => [s.id, 0]));

  for (let i = 0; i < candidates.length; i++) {
    const p = candidates[i];
    const startIdx = Math.floor(rng() * sorted.length);
    const ordered = pickDeficitWeightedOrder(sorted, counts, ctx.stones.length, targetFrac, startIdx);
    for (let j = 0; j < ordered.length; j++) {
      const size = ordered[j];
      const radius = diameterFor(size, gapBasis) / 2;
      if (!ctx.isInsideWithEdgeGap(p, radius)) continue;
      if (ctx.overlapsAny(p, radius, extraFn)) continue;
      ctx.commit(p, size);
      counts[size.id]++;
      break;
    }
  }

  // At high densities, run a second fine jittered pass for remaining organic pockets.
  if (density >= 70 && sorted.length > 1) {
    const fineCandidates = buildJitteredCandidates(ctx.bounds, Math.max(0.6, step * 0.7), rng);
    for (let i = 0; i < fineCandidates.length; i++) {
      const p = fineCandidates[i];
      const startIdx = Math.floor(rng() * sorted.length);
      const ordered = pickDeficitWeightedOrder(sorted, counts, ctx.stones.length, targetFrac, startIdx);
      for (let j = 0; j < ordered.length; j++) {
        const size = ordered[j];
        const radius = diameterFor(size, gapBasis) / 2;
        if (!ctx.isInsideWithEdgeGap(p, radius)) continue;
        if (ctx.overlapsAny(p, radius, extraFn)) continue;
        ctx.commit(p, size);
        counts[size.id]++;
        break;
      }
    }
  }

  return ctx.stones;
}
