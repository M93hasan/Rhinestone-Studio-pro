import {
  createPlacementContext,
  diameterFor,
  validateAndNormalizePolygon,
  validateGapBasis,
  validateSize,
  validateSizes,
} from './geometry.mjs';
import { placeGridStones } from './grid-placement.mjs';
import { placeStones } from './placement.mjs';
import { placeDoubleLine } from './double-line-placement.mjs';

function context({ outer, holes = [], sizes, gap, edgeGap = 0, gapBasis }) {
  const norm = validateAndNormalizePolygon(outer, holes);
  validateSizes(sizes);
  validateGapBasis(gapBasis);
  if (![gap, edgeGap].every(Number.isFinite) || gap < 0 || edgeGap < 0) {
    throw new Error('Invalid settings');
  }
  const maxDiameter = Math.max(...sizes.map((s) => diameterFor(s, gapBasis)));
  return createPlacementContext({
    ...norm,
    gap,
    edgeGap,
    gapBasis,
    cellSize: maxDiameter + gap || 1,
  });
}

function tryPlace(ctx, point, size, basis) {
  const radius = diameterFor(size, basis) / 2;
  if (!ctx.isInsideWithEdgeGap(point, radius) || ctx.overlapsAny(point, radius)) return false;
  ctx.commit(point, size);
  return true;
}

/** Parallel sinusoidal or triangular rows. Spacing is tested at each point. */
export function placeWavyRows({
  outer,
  holes = [],
  size,
  gap,
  edgeGap = 0,
  gapBasis,
  amplitude = 2,
  wavelength = 16,
  zigzag = false,
}) {
  validateSize(size);
  if (
    !Number.isFinite(amplitude) ||
    amplitude < 0 ||
    amplitude > 20 ||
    !Number.isFinite(wavelength) ||
    wavelength < 2 ||
    wavelength > 100
  ) {
    throw new Error('Invalid wave settings');
  }
  const ctx = context({ outer, holes, sizes: [size], gap, edgeGap, gapBasis });
  const pitch = diameterFor(size, gapBasis) + gap;
  const b = ctx.bounds;
  const cols = Math.ceil(b.width / pitch) + 1;
  const rows = Math.ceil((b.height + 2 * amplitude) / pitch) + 2;
  if (cols * rows > 200000) throw new Error('Candidate limit exceeded');
  for (let col = 0; col <= cols; col++) {
    const x = b.minX + col * pitch;
    const phase = (x - b.minX) / wavelength;
    const wave = zigzag
      ? 1 - 4 * Math.abs(phase - Math.floor(phase) - 0.5)
      : Math.sin(phase * 2 * Math.PI);
    for (let row = -1; row <= rows; row++) {
      tryPlace(ctx, { x, y: b.minY - amplitude + row * pitch + amplitude * wave }, size, gapBasis);
    }
  }
  return ctx.stones;
}

/** Cycles selected stone definitions, including colors, on a grid. */
export function placeMosaic({ outer, holes = [], sizes, gap, edgeGap = 0, gapBasis }) {
  const ctx = context({ outer, holes, sizes, gap, edgeGap, gapBasis });
  const pitch = Math.max(...sizes.map((s) => diameterFor(s, gapBasis))) + gap;
  const b = ctx.bounds;
  const cols = Math.ceil(b.width / pitch);
  const rows = Math.ceil(b.height / pitch);
  if ((cols + 1) * (rows + 1) > 200000) throw new Error('Candidate limit exceeded');
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= cols; col++) {
      const size = sizes[(row + col) % sizes.length];
      tryPlace(
        ctx,
        { x: b.minX + (col + 0.5) * pitch, y: b.minY + (row + 0.5) * pitch },
        size,
        gapBasis,
      );
    }
  }
  return ctx.stones;
}

/** Size changes from largest in the center to smallest on outer rings. */
export function placeSteppedRings({
  outer,
  holes = [],
  sizes,
  gap,
  edgeGap = 0,
  gapBasis,
  ringGap = 0.8,
}) {
  if (!Number.isFinite(ringGap) || ringGap < 0 || ringGap > 10) {
    throw new Error('Invalid ring gap');
  }
  const ctx = context({ outer, holes, sizes, gap, edgeGap, gapBasis });
  const sorted = [...sizes].sort((a, b) => diameterFor(b, gapBasis) - diameterFor(a, gapBasis));
  const maxD = diameterFor(sorted[0], gapBasis);
  const pitch = maxD + Math.max(gap, ringGap);
  const b = ctx.bounds;
  const center = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  const maxR = Math.hypot(b.width, b.height) / 2;
  const rings = Math.ceil(maxR / pitch);
  if (rings > 5000) throw new Error('Ring limit exceeded');
  tryPlace(ctx, center, sorted[0], gapBasis);
  let candidates = 0;
  for (let k = 1; k <= rings; k++) {
    const radius = k * pitch;
    const n = Math.max(1, Math.floor((2 * Math.PI * radius) / (maxD + gap)));
    candidates += n;
    if (candidates > 200000) throw new Error('Candidate limit exceeded');
    const size = sorted[Math.min(sorted.length - 1, Math.floor((k / Math.max(1, rings)) * sorted.length))];
    for (let i = 0; i < n; i++) {
      const angle = (2 * Math.PI * i) / n;
      tryPlace(
        ctx,
        { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) },
        size,
        gapBasis,
      );
    }
  }
  return ctx.stones;
}

/** Two zones split along the x or y axis. Cross-zone spacing is checked. */
export function placeRegional({
  outer,
  holes = [],
  sizes,
  gap,
  edgeGap = 0,
  gapBasis,
  step = 1.5,
  seed = 1,
  axis = 'vertical',
  split = 50,
  first = 'grid',
  second = 'natural-mixed',
  third,
}) {
  if (
    !['vertical', 'horizontal'].includes(axis) ||
    !Number.isFinite(split) ||
    split < 10 ||
    split > 90 ||
    !['grid', 'honeycomb', 'natural-mixed'].includes(first) ||
    (third !== undefined && !['grid', 'honeycomb', 'natural-mixed'].includes(third)) ||
    !['grid', 'honeycomb', 'natural-mixed'].includes(second)
  ) {
    throw new Error('Invalid region settings');
  }
  const ctx = context({ outer, holes, sizes, gap, edgeGap, gapBasis });
  const b = ctx.bounds;
  const generate = (pattern) =>
    pattern === 'natural-mixed'
      ? placeStones({ outer, holes, sizes, gap, edgeGap, gapBasis, step, seed })
      : placeGridStones({ outer, holes, size: sizes[0], gap, edgeGap, gapBasis, pattern });
  const byId = new Map(sizes.map((s) => [s.id, s]));
  const patterns = third ? [first, second, third] : [first, second];
  const cache = new Map();
  for (const [index, pattern] of patterns.entries()) {
    if (!cache.has(pattern)) cache.set(pattern, generate(pattern));
    for (const stone of cache.get(pattern)) {
      const percent =
        axis === 'vertical'
          ? ((stone.x - b.minX) / b.width) * 100
          : ((stone.y - b.minY) / b.height) * 100;
      const zone = percent < split ? 0 : third && percent >= (split+100)/2 ? 2 : 1;
      if (index !== zone) continue;
      const size = byId.get(stone.id);
      if (size) tryPlace(ctx, stone, size, gapBasis);
    }
  }
  return ctx.stones;
}

/** Multiple parallel rows on selected side(s), with collision checks across all rows. */
export function placeMultipleLines({
  rings,
  size,
  gap,
  gapBasis,
  lineOffset = 1,
  side = 'both',
  rowCount = 2,
}) {
  validateSize(size);
  validateGapBasis(gapBasis);
  if (!Number.isInteger(rowCount) || rowCount < 1 || rowCount > 5) {
    throw new Error('Invalid row count');
  }
  const minDistance = diameterFor(size, gapBasis) + gap;
  const cells = new Map();
  const kept = [];
  for (let i = 0; i < rowCount; i++) {
    for (const s of placeDoubleLine({
      rings,
      size,
      gap,
      gapBasis,
      lineOffset: lineOffset + i * minDistance,
      side,
    })) {
      const x = Math.floor(s.x / minDistance);
      const y = Math.floor(s.y / minDistance);
      let collision = false;
      for (let dx = -1; dx <= 1 && !collision; dx++) {
        for (let dy = -1; dy <= 1 && !collision; dy++) {
          collision = (cells.get(`${x + dx},${y + dy}`) ?? []).some(
            (p) => Math.hypot(p.x - s.x, p.y - s.y) + 1e-9 < minDistance,
          );
        }
      }
      if (!collision) {
        kept.push(s);
        const key = `${x},${y}`;
        const a = cells.get(key) ?? [];
        a.push(s);
        cells.set(key, a);
      }
    }
  }
  return kept;
}
