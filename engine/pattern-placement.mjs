import {
  createPlacementContext,
  createRng,
  diameterFor,
  inside,
  validateAndNormalizePolygon,
  validateGapBasis,
  validateSize,
  validateSizes,
} from './geometry.mjs';

/**
 * Çapraz Sıralar:
 * Açısı ve satırlar arası mesafesi ayarlanabilen düzenli açılı tek boy taş dizilimi.
 */
export function placeDiagonalRows({
  outer,
  holes = [],
  size,
  gap,
  edgeGap = 0,
  gapBasis,
  angleDeg = 45,
  rowGap = 1.0,
}) {
  const norm = validateAndNormalizePolygon(outer, holes);
  validateSize(size);
  validateGapBasis(gapBasis);
  if (
    ![gap, edgeGap, angleDeg, rowGap].every(Number.isFinite) ||
    gap < 0 ||
    edgeGap < 0 ||
    angleDeg < -90 ||
    angleDeg > 90 ||
    rowGap < 0
  ) {
    throw new Error('Invalid settings');
  }

  const diameter = diameterFor(size, gapBasis);
  const radius = diameter / 2;
  const colPitch = diameter + gap;
  const rowPitch = diameter + Math.max(gap, rowGap);
  const rad = (angleDeg * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const vx = -Math.sin(rad);
  const vy = Math.cos(rad);

  const ctx = createPlacementContext({
    outer: norm.outer,
    holes: norm.holes,
    gap,
    edgeGap,
    gapBasis,
    cellSize: Math.max(colPitch, rowPitch),
  });

  const cx = (ctx.bounds.minX + ctx.bounds.maxX) / 2;
  const cy = (ctx.bounds.minY + ctx.bounds.maxY) / 2;
  const halfDiag = Math.hypot(ctx.bounds.width, ctx.bounds.height) / 2 + Math.max(colPitch, rowPitch);
  const maxCols = Math.ceil((2 * halfDiag) / colPitch) + 2;
  const maxRows = Math.ceil((2 * halfDiag) / rowPitch) + 2;
  if (maxCols * maxRows > 200000) throw new Error('Candidate limit exceeded');

  const evaluatePhase = (uPhase, vPhase) => {
    const placed = [];
    const startRow = -Math.ceil(halfDiag / rowPitch);
    const endRow = Math.ceil(halfDiag / rowPitch);
    const startCol = -Math.ceil(halfDiag / colPitch);
    const endCol = Math.ceil(halfDiag / colPitch);

    for (let r = startRow; r <= endRow; r++) {
      const vDist = vPhase + r * rowPitch;
      for (let c = startCol; c <= endCol; c++) {
        const uDist = uPhase + c * colPitch;
        const pt = {
          x: cx + uDist * ux + vDist * vx,
          y: cy + uDist * uy + vDist * vy,
        };
        if (!ctx.isInsideWithEdgeGap(pt, radius)) continue;
        placed.push({
          x: pt.x,
          y: pt.y,
          id: size.id,
          stoneDiameter: size.stoneDiameter,
          holeDiameter: size.holeDiameter,
        });
      }
    }
    return placed;
  };

  let best = [];
  for (const uPhase of [0, colPitch / 2]) {
    for (const vPhase of [0, rowPitch / 2]) {
      const candidate = evaluatePhase(uPhase, vPhase);
      if (candidate.length > best.length) best = candidate;
    }
  }
  return best;
}

function resolveCenter(bounds, centerOffsetX, centerOffsetY) {
  return {
    x: bounds.minX + bounds.width * (0.5 + centerOffsetX / 100),
    y: bounds.minY + bounds.height * (0.5 + centerOffsetY / 100),
  };
}

function buildCenterShapeWarning(stones, center, outer, holes, modeLabel) {
  const centerInside = inside(center, outer) && !holes.some((h) => inside(center, h));
  if (stones.length === 0) {
    return `${modeLabel} için bu şekil veya merkez konumu uygun alan bırakmıyor; merkez kaydırmayı ya da farklı bir yerleşim türü seçmeyi deneyin.`;
  }
  if (!centerInside && stones.length < 12) {
    return `Seçilen merkez şeklin dışında veya iç boşluğunda kaldığından ${modeLabel.toLowerCase()} yalnızca kısmi alanlarda oluştu.`;
  }
  return undefined;
}

/**
 * Dairesel (Halka) Dizim:
 * Merkez noktasından dışa doğru eş merkezli dairesel sıralar oluşturur.
 */
export function placeCircularRings({
  outer,
  holes = [],
  size,
  gap,
  edgeGap = 0,
  gapBasis,
  centerOffsetX = 0,
  centerOffsetY = 0,
  ringGap = 0.8,
}) {
  const norm = validateAndNormalizePolygon(outer, holes);
  validateSize(size);
  validateGapBasis(gapBasis);
  if (
    ![gap, edgeGap, centerOffsetX, centerOffsetY, ringGap].every(Number.isFinite) ||
    gap < 0 ||
    edgeGap < 0 ||
    ringGap < 0 ||
    centerOffsetX < -50 ||
    centerOffsetX > 50 ||
    centerOffsetY < -50 ||
    centerOffsetY > 50
  ) {
    throw new Error('Invalid settings');
  }

  const diameter = diameterFor(size, gapBasis);
  const radius = diameter / 2;
  const arcPitch = diameter + gap;
  const ringPitch = diameter + Math.max(gap, ringGap);

  const ctx = createPlacementContext({
    outer: norm.outer,
    holes: norm.holes,
    gap,
    edgeGap,
    gapBasis,
    cellSize: Math.max(arcPitch, ringPitch),
  });

  const center = resolveCenter(ctx.bounds, centerOffsetX, centerOffsetY);
  const maxDist = norm.outer.reduce(
    (max, p) => Math.max(max, Math.hypot(p.x - center.x, p.y - center.y)),
    0,
  );
  const maxRings = Math.ceil(maxDist / ringPitch) + 1;
  if (maxRings > 5000) throw new Error('Ring limit exceeded');

  if (ctx.isInsideWithEdgeGap(center, radius)) {
    ctx.commit(center, size);
  }

  for (let k = 1; k <= maxRings; k++) {
    const r = k * ringPitch;
    const circumference = 2 * Math.PI * r;
    const count = Math.floor((circumference + 1e-9) / arcPitch);
    if (count < 1) continue;
    const dTheta = (2 * Math.PI) / count;
    const phase = (k % 2) * (dTheta / 2);
    for (let i = 0; i < count; i++) {
      const theta = phase + i * dTheta;
      const pt = { x: center.x + r * Math.cos(theta), y: center.y + r * Math.sin(theta) };
      if (!ctx.isInsideWithEdgeGap(pt, radius)) continue;
      if (ctx.overlapsAny(pt, radius)) continue;
      ctx.commit(pt, size);
    }
  }

  return {
    stones: ctx.stones,
    warning: buildCenterShapeWarning(ctx.stones, center, norm.outer, norm.holes, 'Dairesel (Halka) Dizim'),
  };
}

/**
 * Spiral Dizim:
 * Merkezden dışa kesintisiz Arşimet spirali boyunca taş yerleştirir.
 */
export function placeSpiralStones({
  outer,
  holes = [],
  size,
  gap,
  edgeGap = 0,
  gapBasis,
  centerOffsetX = 0,
  centerOffsetY = 0,
  ringGap = 0.8,
}) {
  const norm = validateAndNormalizePolygon(outer, holes);
  validateSize(size);
  validateGapBasis(gapBasis);
  if (
    ![gap, edgeGap, centerOffsetX, centerOffsetY, ringGap].every(Number.isFinite) ||
    gap < 0 ||
    edgeGap < 0 ||
    ringGap < 0 ||
    centerOffsetX < -50 ||
    centerOffsetX > 50 ||
    centerOffsetY < -50 ||
    centerOffsetY > 50
  ) {
    throw new Error('Invalid settings');
  }

  const diameter = diameterFor(size, gapBasis);
  const radius = diameter / 2;
  const arcPitch = diameter + gap;
  const ringPitch = diameter + Math.max(gap, ringGap);
  const b = ringPitch / (2 * Math.PI);

  const ctx = createPlacementContext({
    outer: norm.outer,
    holes: norm.holes,
    gap,
    edgeGap,
    gapBasis,
    cellSize: Math.max(arcPitch, ringPitch),
  });

  const center = resolveCenter(ctx.bounds, centerOffsetX, centerOffsetY);
  const maxDist = norm.outer.reduce(
    (max, p) => Math.max(max, Math.hypot(p.x - center.x, p.y - center.y)),
    0,
  );

  if (ctx.isInsideWithEdgeGap(center, radius)) {
    ctx.commit(center, size);
  }

  const stepArc = Math.min(0.25, arcPitch / 8);
  let theta = arcPitch / Math.max(b, 1e-3);
  let guard = 0;
  while (guard++ < 400000) {
    const r = b * theta;
    if (r > maxDist + ringPitch) break;
    const pt = { x: center.x + r * Math.cos(theta), y: center.y + r * Math.sin(theta) };
    if (ctx.isInsideWithEdgeGap(pt, radius) && !ctx.overlapsAny(pt, radius)) {
      ctx.commit(pt, size);
    }
    const dsDenom = Math.hypot(r, b);
    theta += stepArc / Math.max(dsDenom, 0.25);
  }

  return {
    stones: ctx.stones,
    warning: buildCenterShapeWarning(ctx.stones, center, norm.outer, norm.holes, 'Spiral Dizim'),
  };
}

/**
 * Merkezden Dışa (Işınsal):
 * Seçilen merkez noktasından ışınsal hatlar boyunca dışa yayılır; yoğunluk ve yön desteği sunar.
 */
export function placeRadialOutward({
  outer,
  holes = [],
  sizes,
  gap,
  edgeGap = 0,
  gapBasis,
  centerOffsetX = 0,
  centerOffsetY = 0,
  density = 75,
  radialDirection = 'center-dense',
  seed = 1,
}) {
  const norm = validateAndNormalizePolygon(outer, holes);
  validateSizes(sizes);
  validateGapBasis(gapBasis);
  if (!['uniform', 'center-dense', 'edge-dense'].includes(radialDirection)) {
    throw new Error('Invalid radial direction');
  }
  if (
    ![gap, edgeGap, centerOffsetX, centerOffsetY, density, seed].every(Number.isFinite) ||
    gap < 0 ||
    edgeGap < 0 ||
    centerOffsetX < -50 ||
    centerOffsetX > 50 ||
    centerOffsetY < -50 ||
    centerOffsetY > 50 ||
    density < 10 ||
    density > 100
  ) {
    throw new Error('Invalid settings');
  }

  const rng = createRng(seed * 1103515245 + 7);
  const sorted = [...sizes].sort((a, b) => diameterFor(b, gapBasis) - diameterFor(a, gapBasis));
  const avgDiam = sorted.reduce((sum, s) => sum + diameterFor(s, gapBasis), 0) / sorted.length;
  const maxDiam = diameterFor(sorted[0], gapBasis);
  const minDiam = diameterFor(sorted[sorted.length - 1], gapBasis);
  const baseExtra = ((100 - density) / 90) * Math.max(2.4, avgDiam * 1.6);
  const maxRadialSpanExtra = Math.max(2.5, avgDiam * 1.6);
  const cellSize = maxDiam + gap + baseExtra + maxRadialSpanExtra;

  const ctx = createPlacementContext({
    outer: norm.outer,
    holes: norm.holes,
    gap,
    edgeGap,
    gapBasis,
    cellSize,
  });

  const center = resolveCenter(ctx.bounds, centerOffsetX, centerOffsetY);
  const maxDist = Math.max(
    1,
    norm.outer.reduce((max, p) => Math.max(max, Math.hypot(p.x - center.x, p.y - center.y)), 0),
  );

  const extraAtU = (u) => {
    if (radialDirection === 'center-dense') return baseExtra + u * maxRadialSpanExtra;
    if (radialDirection === 'edge-dense') return baseExtra + (1 - u) * maxRadialSpanExtra;
    return baseExtra;
  };
  const extraGapFn = (cand, existing) => (cand.extra + (existing.extra ?? 0)) / 2;

  // Center stone
  const centerExtra = extraAtU(0);
  const centerSize = sorted[0];
  const centerRadius = diameterFor(centerSize, gapBasis) / 2;
  if (ctx.isInsideWithEdgeGap(center, centerRadius)) {
    ctx.commit(center, centerSize, { extra: centerExtra });
  }

  // Primary and interleaved secondary rays ensure genuine radial spoke structure.
  const baseRays = Math.max(8, Math.round(10 + (density / 100) * 18));
  const totalRays = baseRays * 2;
  const stepR = Math.max(0.35, minDiam / 4);
  const rayAngles = [];
  for (let pass = 0; pass < 2; pass++) {
    for (let k = pass; k < totalRays; k += 2) {
      rayAngles.push((k * 2 * Math.PI) / totalRays);
    }
  }

  for (let rayIdx = 0; rayIdx < rayAngles.length; rayIdx++) {
    const theta = rayAngles[rayIdx];
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    for (let r = minDiam + gap; r <= maxDist; r += stepR) {
      const u = Math.min(1, r / maxDist);
      const pt = { x: center.x + r * cosT, y: center.y + r * sinT };
      const extra = extraAtU(u);
      const candMeta = { x: pt.x, y: pt.y, extra };
      const startSizeIdx =
        sorted.length === 1
          ? 0
          : radialDirection === 'center-dense'
            ? Math.min(sorted.length - 1, Math.floor(u * sorted.length))
            : Math.floor(rng() * sorted.length);
      for (let off = 0; off < sorted.length; off++) {
        const size = sorted[(startSizeIdx + off) % sorted.length];
        const radius = diameterFor(size, gapBasis) / 2;
        if (!ctx.isInsideWithEdgeGap(pt, radius)) continue;
        if (ctx.overlapsAny(candMeta, radius, extraGapFn)) continue;
        ctx.commit(pt, size, { extra });
        break;
      }
    }
  }

  const stones = ctx.stones.map(({ extra: _extra, ...stone }) => stone);
  return {
    stones,
    warning: buildCenterShapeWarning(stones, center, norm.outer, norm.holes, 'Merkezden Dışa dizim'),
  };
}
