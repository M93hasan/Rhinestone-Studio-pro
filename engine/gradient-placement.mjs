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
    startDensity < 0 ||
    startDensity > 100 ||
    endDensity < 0 ||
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
    return ((100 - localDensity) / 100) * maxExtraGap;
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

  // Variable-density Poisson disks. A random active sample proposes
  // neighbours in an annulus. The symmetric spacing rule uses both local
  // densities and both actual radii, even across a sharp transition.
  if (!startDensity && !endDensity) return [];
  const active = [];
  const extraGapFn = (p,q) => (p.extra+q.extra)/2;
  function tryPoint(p,first) {
    const t=progress(p);
    const density=startDensity+(endDensity-startDensity)*t;
    if (density<=0 || (density<10 && rng()*10>density)) return false;
    const extra=extraGapAtT(t);
    const candidate={...p,extra};
    for (let k=0;k<sorted.length;k++) {
      const size=sorted[(first+k)%sorted.length];
      const radius=diameterFor(size,gapBasis)/2;
      if (ctx.overlapsAny(candidate,radius,extraGapFn) || !ctx.isInsideWithEdgeGap(p,radius)) continue;
      active.push(ctx.commit(p,size,{extra}));
      return true;
    }
    return false;
  }

  // Restart in disconnected pockets and narrow strips. Limit restart
  // candidates with the same adaptive grid used for size gradients.
  const seeds=generateCandidates(ctx.bounds,Math.max(step,avgDiam*0.55),rng);
  let attempts=0;
  for (const seedPoint of seeds) {
    if (!tryPoint(seedPoint,Math.floor(rng()*sorted.length))) continue;
    while (active.length && attempts<400000) {
      const i=Math.floor(rng()*active.length);
      const p=active[i];
      let placed=false;
      for (let k=0;k<14;k++) {
        attempts++;
        const first=Math.floor(rng()*sorted.length);
        const angle=rng()*2*Math.PI;
        const near=(diameterFor(p,gapBasis)+diameterFor(sorted[first],gapBasis))/2+gap+p.extra;
        const distance=near*Math.sqrt(1+1.6*rng());
        if (tryPoint({x:p.x+distance*Math.cos(angle),y:p.y+distance*Math.sin(angle)},first)) {
          placed=true;
          break;
        }
      }
      if (!placed) {
        active[i]=active[active.length-1];
        active.pop();
      }
    }
  }
  if (sorted.length>1) {
    for (const p of generateCandidates(ctx.bounds,Math.max(0.55,step*0.65),rng)) {
      if (startDensity+(endDensity-startDensity)*progress(p)>=70) tryPoint(p,sorted.length-1);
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
