import {
  createPlacementContext,
  createRng,
  diameterFor,
  shuffleInPlace,
  validateAndNormalizePolygon,
  validateGapBasis,
  validateSizes,
} from './geometry.mjs';

const VALID_DIRECTIONS = ['right', 'left', 'down', 'up'];

function progressAlongDirection(p, bounds, direction) {
  let raw = 0;
  if (direction === 'right') {
    raw = (p.x - bounds.minX) / Math.max(1e-6, bounds.width);
  } else if (direction === 'left') {
    raw = (bounds.maxX - p.x) / Math.max(1e-6, bounds.width);
  } else if (direction === 'down') {
    raw = (p.y - bounds.minY) / Math.max(1e-6, bounds.height);
  } else {
    raw = (bounds.maxY - p.y) / Math.max(1e-6, bounds.height);
  }
  return Math.max(0, Math.min(1, raw));
}

function generateCandidates(bounds, step, rng) {
  // Bound both passes, including long narrow designs. Only coarsen the
  // search grid, never the physical stone sizes or required clearances.
  const cells = pitch => (Math.floor(bounds.width/pitch)+1)*(Math.floor(bounds.height/pitch)+1);
  if (cells(step)>200000) {
    let low=step, high=Math.max(bounds.width,bounds.height);
    for (let i=0;i<32;i++) {
      const mid=(low+high)/2;
      if (cells(mid)>200000) low=mid;
      else high=mid;
    }
    step=high;
  }
  const nx = Math.floor(bounds.width / step) + 1;
  const ny = Math.floor(bounds.height / step) + 1;
  const candidates = [];
  const jitter = step * 0.35;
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
 * Yoğundan Seyreğe Geçiş:
 * Başlangıç kenarında startDensity yoğunluğunda başlar, seçilen yönde endDensity yoğunluğuna
 * doğrusal olarak seyrelir. Hem tek boy hem çoklu taş boyuyla çalışır.
 */
export function placeDensityGradient({
  outer,
  holes = [],
  sizes,
  gap,
  edgeGap = 0,
  gapBasis,
  direction = 'right',
  axis,
  startDensity = 100,
  endDensity = 20,
  step = 0.9,
  seed = 1,
}) {
  const norm = validateAndNormalizePolygon(outer, holes);
  validateSizes(sizes);
  validateGapBasis(gapBasis);
  if (!VALID_DIRECTIONS.includes(direction)) throw new Error('Invalid gradient direction');
  if (
    ![gap, edgeGap, startDensity, endDensity, step, seed].every(Number.isFinite) ||
    gap < 0 ||
    edgeGap < 0 ||
    step <= 0 ||
    startDensity < 10 ||
    startDensity > 100 ||
    endDensity < 10 ||
    endDensity > 100
  ) {
    throw new Error('Invalid settings');
  }

  const rng = createRng(seed * 2246822519 + 11);
  const sorted = [...sizes].sort((a, b) => diameterFor(b, gapBasis) - diameterFor(a, gapBasis));
  const avgDiam = sorted.reduce((sum, s) => sum + diameterFor(s, gapBasis), 0) / sorted.length;
  const maxDiam = diameterFor(sorted[0], gapBasis);
  const maxExtraGap = Math.max(3.0, avgDiam * 2.1);

  const extraGapAtT = (t) => {
    const localDensity = startDensity + (endDensity - startDensity) * t;
    return ((100 - localDensity) / 90) * maxExtraGap;
  };

  const cellSize = maxDiam + gap + maxExtraGap;
  const ctx = createPlacementContext({
    outer: norm.outer,
    holes: norm.holes,
    gap,
    edgeGap,
    gapBasis,
    cellSize,
  });

  let progress = p => progressAlongDirection(p,ctx.bounds,direction);
  if (axis) {
    const {start,end}=axis;
    const dx=end.x-start.x, dy=end.y-start.y, length2=dx*dx+dy*dy;
    if (!Number.isFinite(length2) || length2<=0) throw new Error('Invalid gradient axis');
    progress = p => Math.max(0,Math.min(1,((p.x-start.x)*dx+(p.y-start.y)*dy)/length2));
  }

  const rawCandidates = generateCandidates(ctx.bounds, step, rng).map((p) => {
    const t = progress(p);
    const localDensity = startDensity + (endDensity - startDensity) * t;
    return { p, t, extra: extraGapAtT(t), localDensity };
  });

  // Sort by highest local density first (bucketed to preserve natural jitter within bands).
  rawCandidates.sort((a, b) => Math.round(b.localDensity / 8) - Math.round(a.localDensity / 8));

  const extraGapFn = (cand, existing) => (cand.extra + (existing.extra ?? 0)) / 2;

  for (let i = 0; i < rawCandidates.length; i++) {
    const item = rawCandidates[i];
    const candWithMeta = { x: item.p.x, y: item.p.y, extra: item.extra };
    if (item.localDensity >= 75) {
      // Dense zone: try largest-to-smallest for natural tight packing.
      for (let sIdx = 0; sIdx < sorted.length; sIdx++) {
        const size = sorted[sIdx];
        const radius = diameterFor(size, gapBasis) / 2;
        if (!ctx.isInsideWithEdgeGap(item.p, radius)) continue;
        if (ctx.overlapsAny(candWithMeta, radius, extraGapFn)) continue;
        ctx.commit(item.p, size, { extra: item.extra });
        break;
      }
    } else {
      // Transition / sparse zone: rotate across sizes so multiple sizes stay visible.
      const startIdx = Math.floor(rng() * sorted.length);
      for (let offset = 0; offset < sorted.length; offset++) {
        const size = sorted[(startIdx + offset) % sorted.length];
        const radius = diameterFor(size, gapBasis) / 2;
        if (!ctx.isInsideWithEdgeGap(item.p, radius)) continue;
        if (ctx.overlapsAny(candWithMeta, radius, extraGapFn)) continue;
        ctx.commit(item.p, size, { extra: item.extra });
        break;
      }
    }
  }

  // Secondary pocket fill restricted to dense regions (localDensity >= 70).
  if (sorted.length > 1) {
    const fineCandidates = generateCandidates(ctx.bounds, Math.max(0.55, step * 0.65), rng);
    for (let i = 0; i < fineCandidates.length; i++) {
      const p = fineCandidates[i];
      const t = progress(p);
      const localDensity = startDensity + (endDensity - startDensity) * t;
      if (localDensity < 70) continue;
      const extra = extraGapAtT(t);
      const candWithMeta = { x: p.x, y: p.y, extra };
      for (let sIdx = 1; sIdx < sorted.length; sIdx++) {
        const size = sorted[sIdx];
        const radius = diameterFor(size, gapBasis) / 2;
        if (!ctx.isInsideWithEdgeGap(p, radius)) continue;
        if (ctx.overlapsAny(candWithMeta, radius, extraGapFn)) continue;
        ctx.commit(p, size, { extra });
        break;
      }
    }
  }

  return ctx.stones.map(({ extra: _extra, ...stone }) => stone);
}

/**
 * Büyükten Küçüğe Geçiş:
 * Seçilen yönde büyük taşların ağırlığını azaltıp küçük taşların ağırlığını artırır.
 * Gerçek taş/delik çaplarını değiştirmeden yalnızca seçilen boyları kullanır.
 */
export function placeSizeGradient({
  outer,
  holes = [],
  sizes,
  gap,
  edgeGap = 0,
  gapBasis,
  direction = 'right',
  step = 0.85,
  seed = 1,
}) {
  const norm = validateAndNormalizePolygon(outer, holes);
  validateSizes(sizes);
  validateGapBasis(gapBasis);
  if (!VALID_DIRECTIONS.includes(direction)) throw new Error('Invalid gradient direction');
  if (![gap, edgeGap, step, seed].every(Number.isFinite) || gap < 0 || edgeGap < 0 || step <= 0) {
    throw new Error('Invalid settings');
  }

  const rng = createRng(seed * 3266489917 + 23);
  const sorted = [...sizes].sort((a, b) => diameterFor(b, gapBasis) - diameterFor(a, gapBasis));
  const k = sorted.length;
  const maxDiam = diameterFor(sorted[0], gapBasis);
  const ctx = createPlacementContext({
    outer: norm.outer,
    holes: norm.holes,
    gap,
    edgeGap,
    gapBasis,
    cellSize: maxDiam + gap,
  });

  const candidates = generateCandidates(ctx.bounds, step, rng).map((p) => {
    const t = progressAlongDirection(p, ctx.bounds, direction);
    const targetU = t * Math.max(0, k - 1);
    const jitteredU = Math.max(0, Math.min(k - 1, targetU + (rng() - 0.5) * 0.55));
    return { p, t, targetU, prefIdx: Math.round(jitteredU) };
  });

  // Pass 1: place each size in its preferred gradient zone from largest to smallest.
  for (let band = 0; band < k; band++) {
    const size = sorted[band];
    const radius = diameterFor(size, gapBasis) / 2;
    for (let i = 0; i < candidates.length; i++) {
      const item = candidates[i];
      if (item.prefIdx !== band) continue;
      if (!ctx.isInsideWithEdgeGap(item.p, radius)) continue;
      if (ctx.overlapsAny(item.p, radius)) continue;
      ctx.commit(item.p, size);
    }
  }

  // Pass 2: fill remaining pockets using sizes appropriate for the local gradient position
  // (never placing oversized stones at the small-stone end).
  const fineCandidates = generateCandidates(ctx.bounds, Math.max(0.5, step * 0.65), rng);
  for (let i = 0; i < fineCandidates.length; i++) {
    const p = fineCandidates[i];
    const t = progressAlongDirection(p, ctx.bounds, direction);
    const minAllowedIdx = k === 1 ? 0 : Math.min(k - 1, Math.floor(t * (k - 0.15)));
    const targetIdx = t * (k - 1);
    const order = [];
    for (let idx = minAllowedIdx; idx < k; idx++) order.push(idx);
    order.sort((a, b) => Math.abs(a - targetIdx) - Math.abs(b - targetIdx));
    for (const idx of order) {
      const size = sorted[idx];
      const radius = diameterFor(size, gapBasis) / 2;
      if (!ctx.isInsideWithEdgeGap(p, radius)) continue;
      if (ctx.overlapsAny(p, radius)) continue;
      ctx.commit(p, size);
      break;
    }
  }

  return ctx.stones;
}
