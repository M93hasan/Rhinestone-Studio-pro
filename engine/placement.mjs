import { diameterFor } from './geometry.mjs';
// All coordinates and diameters are in millimetres.
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function inside(point, ring) {
  let result = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.y > point.y) !== (b.y > point.y) &&
        point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) result = !result;
  }
  return result;
}

function edgeDistance(p, ring) {
  let nearest = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const length2 = dx * dx + dy * dy;
    const t = length2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2)) : 0;
    nearest = Math.min(nearest, distance(p, { x: a.x + t * dx, y: a.y + t * dy }));
  }
  return nearest;
}

const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
function segmentsIntersect(a, b, c, d) {
  const eps = 1e-10;
  const within = (p, q, r) => Math.abs(cross(p, q, r)) <= eps &&
    r.x >= Math.min(p.x, q.x) - eps && r.x <= Math.max(p.x, q.x) + eps &&
    r.y >= Math.min(p.y, q.y) - eps && r.y <= Math.max(p.y, q.y) + eps;
  const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
  if (within(a,b,c) || within(a,b,d) || within(c,d,a) || within(c,d,b)) return true;
  return ((abC > eps && abD < -eps) || (abC < -eps && abD > eps)) &&
    ((cdA > eps && cdB < -eps) || (cdA < -eps && cdB > eps));
}

function validateRings(outer, holes) {
  const rings = [outer, ...holes];
  if (rings.reduce((n, r) => n + r.length, 0) > 2000) throw new Error('Polygon vertex limit exceeded');
  for (const ring of rings) {
    let area = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      if (distance(a, b) <= 1e-10) throw new Error('Duplicate polygon vertex');
      const c = ring[(i + 2) % ring.length];
      if (Math.abs(cross(a, b, c)) <= 1e-10 && (b.x-a.x)*(c.x-b.x) + (b.y-a.y)*(c.y-b.y) < 0) throw new Error('Overlapping polygon edges');
      area += a.x * b.y - b.x * a.y;
      for (let j = i + 1; j < ring.length; j++) {
        if (j === i + 1 || (i === 0 && j === ring.length - 1)) continue;
        if (segmentsIntersect(a, b, ring[j], ring[(j + 1) % ring.length])) throw new Error('Self-intersecting polygon');
      }
    }
    if (Math.abs(area) <= 1e-10) throw new Error('Degenerate polygon');
  }
  for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) {
    const a = rings[i], b = rings[j];
    for (let k = 0; k < a.length; k++) for (let l = 0; l < b.length; l++) {
      if (segmentsIntersect(a[k], a[(k+1)%a.length], b[l], b[(l+1)%b.length])) throw new Error('Polygon boundaries intersect');
    }
    if (i === 0 ? !inside(b[0], a) : inside(a[0], b) || inside(b[0], a)) throw new Error('Invalid polygon holes');
  }
}

/** Experimental greedy placement. gapBasis must be explicitly selected. */
export function placeStones({ outer, holes = [], sizes, gap, edgeGap = 0, gapBasis, step = 0.5, seed = 1, refine = true, existingStones = [], ratios = undefined }) {
  if (!Array.isArray(outer) || outer.length < 3 || !Array.isArray(holes) || holes.some(r => !Array.isArray(r) || r.length < 3)) throw new Error('Invalid polygon');
  if ([outer, ...holes].some(r => r.some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y)))) throw new Error('Invalid coordinates');
  // Accept the common explicit closing point, without mutating caller data.
  const unclose = ring => ring.length > 3 && distance(ring[0], ring[ring.length - 1]) <= 1e-10 ? ring.slice(0, -1) : ring;
  outer = unclose(outer);
  holes = holes.map(unclose);
  validateRings(outer, holes);
  if (!Array.isArray(sizes) || sizes.length === 0 || sizes.some(s => !s || typeof s.id !== 'string' || !s.id || !Number.isFinite(s.stoneDiameter) || s.stoneDiameter <= 0 || !Number.isFinite(s.holeDiameter) || s.holeDiameter <= 0)) throw new Error('Invalid sizes');
  if (!['stone', 'hole', 'both'].includes(gapBasis)) throw new Error('Choose stone, hole or both gap basis');
  if (![gap, edgeGap, step, seed].every(Number.isFinite) || gap < 0 || edgeGap < 0 || step <= 0 || typeof refine !== 'boolean') throw new Error('Invalid settings');
  if (!Array.isArray(existingStones)) throw new Error('Invalid existingStones');
  if (ratios !== undefined && (ratios === null || typeof ratios !== 'object' || Array.isArray(ratios))) throw new Error('Invalid ratios');

  const diameter = s => diameterFor(s,gapBasis);
  const hasRatios = ratios !== undefined;
  let activeSizes = [...sizes].sort((a, b) => diameter(b) - diameter(a));
  const targetFrac = new Map();
  if (hasRatios) {
    activeSizes = activeSizes.filter(s => {
      const w = ratios[s.id];
      return typeof w === 'number' && Number.isFinite(w) && w > 0;
    });
    if (activeSizes.length === 0) return [];
    const totalWeight = activeSizes.reduce((acc, s) => acc + ratios[s.id], 0);
    for (const s of activeSizes) targetFrac.set(s.id, ratios[s.id] / totalWeight);
  }

  const xs = outer.map(p => p.x), ys = outer.map(p => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const nx = Math.floor((maxX - minX) / step) + 1, ny = Math.floor((maxY - minY) / step) + 1;
  if (nx * ny > 200000) throw new Error('Candidate limit exceeded; increase step');
  let state = seed >>> 0;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  const candidates = [];
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) candidates.push({ x: minX + x * step, y: minY + y * step });
  for (let i = candidates.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [candidates[i], candidates[j]] = [candidates[j], candidates[i]]; }
  const sorted = activeSizes;
  const maxExistingDiameter = existingStones.reduce((max, s) => Math.max(max, diameter(s)), 0);
  const maxDiameter = Math.max(diameter(sorted[0]), maxExistingDiameter);
  const maxRadius = maxDiameter / 2;
  const minRadius = diameter(sorted[sorted.length - 1]) / 2;
  const rings = [outer, ...holes];
  const stones = [];
  // One cell covers the largest possible exclusion distance. Only nearby
  // cells can contain a stone that overlaps the candidate.
  const cellSize = maxDiameter + gap;
  const cells = new Map();
  const cellKey = (x, y) => `${x},${y}`;

  const minBoundaryDistance = p => {
    let nearest = Infinity;
    for (let i = 0; i < rings.length; i++) {
      const d = edgeDistance(p, rings[i]);
      if (d < nearest) nearest = d;
    }
    return nearest;
  };

  const overlapsAny = (p, radius) => {
    const cx = Math.floor((p.x - minX) / cellSize), cy = Math.floor((p.y - minY) / cellSize);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const neighbours = cells.get(cellKey(cx + dx, cy + dy));
      if (!neighbours) continue;
      for (let i = 0; i < neighbours.length; i++) {
        const s = neighbours[i].stone;
        if (distance(p, s) + 1e-9 < radius + diameter(s) / 2 + gap) return true;
      }
    }
    return false;
  };

  const hasCloseSameSize = (p, sizeId, minClusterDist) => {
    const cx = Math.floor((p.x - minX) / cellSize), cy = Math.floor((p.y - minY) / cellSize);
    const span = Math.ceil(minClusterDist / cellSize);
    for (let dy = -span; dy <= span; dy++) for (let dx = -span; dx <= span; dx++) {
      const neighbours = cells.get(cellKey(cx + dx, cy + dy));
      if (!neighbours) continue;
      for (let i = 0; i < neighbours.length; i++) {
        const entry = neighbours[i];
        if (entry.idx < initialCount || entry.stone.id !== sizeId) continue;
        if (distance(p, entry.stone) < minClusterDist) return true;
      }
    }
    return false;
  };

  const counts = Object.fromEntries(sorted.map(s => [s.id, 0]));
  const commit = (p, size) => {
    const stone = { x: p.x, y: p.y, id: size.id, stoneDiameter: size.stoneDiameter, holeDiameter: size.holeDiameter };
    const idx = stones.length;
    stones.push(stone);
    if (idx >= initialCount && counts[size.id] !== undefined) counts[size.id]++;
    const cx = Math.floor((p.x - minX) / cellSize), cy = Math.floor((p.y - minY) / cellSize);
    const key = cellKey(cx, cy);
    let bucket = cells.get(key);
    if (!bucket) { bucket = []; cells.set(key, bucket); }
    bucket.push({ idx, stone });
    return stone;
  };

  let initialCount = 0;
  for (const s of existingStones) {
    commit(s, s);
  }
  initialCount = stones.length;
  // Reset counts for newly placed stones only
  for (const s of sorted) counts[s.id] = 0;

  const tryPlacePoint = (p, size, radius) => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
    const req = radius + edgeGap;
    if (p.x < minX + req - 1e-9 || p.x > maxX - req + 1e-9 ||
        p.y < minY + req - 1e-9 || p.y > maxY - req + 1e-9) return false;
    if (overlapsAny(p, radius)) return false;
    if (!inside(p, outer) || holes.some(r => inside(p, r))) return false;
    if (minBoundaryDistance(p) + 1e-9 < req) return false;
    commit(p, size);
    return true;
  };

  const filterGrid = (pts, dxOff, dyOff) => {
    const valid = [];
    const minReq = minRadius + edgeGap;
    for (let i = 0; i < pts.length; i++) {
      const p = { x: pts[i].x + dxOff, y: pts[i].y + dyOff };
      if (!inside(p, outer) || holes.some(r => inside(p, r))) continue;
      const d = minBoundaryDistance(p);
      if (d + 1e-9 < minReq) continue;
      valid.push({ x: p.x, y: p.y, d });
    }
    return valid;
  };

  const initialGrid = filterGrid(candidates, 0, 0);

  // Ratio-guided multi-size path
  if (hasRatios && sorted.length >= 2) {
    const placedCount = () => stones.length - initialCount;
    const usableArea = Math.max(step * step, initialGrid.length * step * step);
    // Mixed circle packing with interstitials packs closer than a square lattice;
    // compute expected area per stone accounting for size spread.
    const minD = diameter(sorted[sorted.length - 1]);
    const maxD = diameter(sorted[0]);
    const mixCompactness = maxD > minD * 1.15 ? 0.84 : 0.88;
    let weightedEffArea = 0;
    for (const s of sorted) {
      const d = diameter(s);
      weightedEffArea += targetFrac.get(s.id) * ((d + gap) * (d + gap) * mixCompactness);
    }
    const estTotal = Math.max(sorted.length, Math.round(usableArea / Math.max(0.5, weightedEffArea)));

    const half = step / 2;
    const shiftedGrids = refine ? [
      filterGrid(candidates, half, half),
      filterGrid(candidates, half, 0),
      filterGrid(candidates, 0, half),
    ] : [];

    const gridPool = [initialGrid, ...shiftedGrids];
    const waveFracs = [0.60, 0.88, 1.0];

    for (let w = 0; w < waveFracs.length; w++) {
      const waveTarget = Math.round(estTotal * waveFracs[w]);
      let largerPlaced = 0;
      let largerTargetSum = 0;
      for (const size of sorted) {
        const tf = targetFrac.get(size.id);
        let cap = Math.round(waveTarget * tf);
        if (w >= 1 && largerTargetSum >= 0.25 && largerPlaced > 0) {
          const impliedTotal = largerPlaced / largerTargetSum;
          cap = Math.min(cap, Math.max(1, Math.round(impliedTotal * tf * 1.04)));
        }
        if (counts[size.id] < cap) {
          const radius = diameter(size) / 2;
          const req = radius + edgeGap;
          const clusterDist = (diameter(size) + gap) * (tf < 0.4 ? 1.75 : 1.3);

          // Pass A: spatially dispersed placement (avoid clustering same size)
          for (let g = 0; g < gridPool.length && counts[size.id] < cap; g++) {
            const grid = gridPool[g];
            for (let i = 0; i < grid.length && counts[size.id] < cap; i++) {
              const vp = grid[i];
              if (vp.d + 1e-9 < req) continue;
              if (overlapsAny(vp, radius)) continue;
              if (hasCloseSameSize(vp, size.id, clusterDist)) continue;
              commit(vp, size);
            }
          }
          // Pass B: relax clustering check if quota not yet reached in this wave
          for (let g = 0; g < gridPool.length && counts[size.id] < cap; g++) {
            const grid = gridPool[g];
            for (let i = 0; i < grid.length && counts[size.id] < cap; i++) {
              const vp = grid[i];
              if (vp.d + 1e-9 < req) continue;
              if (overlapsAny(vp, radius)) continue;
              commit(vp, size);
            }
          }
        }
        largerPlaced += counts[size.id];
        largerTargetSum += tf;
      }
    }

    if (refine) {
      const eps = 1e-5;
      const edges = [];
      for (const ring of rings) {
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i], b = ring[(i + 1) % ring.length];
          const dx = b.x - a.x, dy = b.y - a.y;
          const len = Math.hypot(dx, dy);
          if (len > 1e-10) {
            edges.push({
              a, tx: dx / len, ty: dy / len, len,
              minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x),
              minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y),
            });
          }
        }
      }

      const canPlaceForRatio = (sizeId, tolerance = 0.025) => {
        const total = placedCount();
        if (total < sorted.length * 2) return true;
        const tf = targetFrac.get(sizeId);
        const projected = (counts[sizeId] + 1) / (total + 1);
        return projected <= tf + tolerance;
      };

      const deficitOrderedSizes = () => {
        const total = Math.max(placedCount(), estTotal, 1);
        return [...sorted].sort((a, b) => {
          const da = targetFrac.get(a.id) - counts[a.id] / total;
          const db = targetFrac.get(b.id) - counts[b.id] / total;
          if (Math.abs(db - da) > 1e-6) return db - da;
          return diameter(b) - diameter(a);
        });
      };

      // Step 2a: Corner bisectors + remaining open shifted-grid deficit sweep
      for (let round = 0; round < 3; round++) {
        let addedInRound = 0;
        for (const size of deficitOrderedSizes()) {
          if (!canPlaceForRatio(size.id, 0.025)) continue;
          const radius = diameter(size) / 2;
          const req = radius + edgeGap;
          const boundaryOffset = req + eps;

          if (round === 0) {
            for (const ring of rings) {
              for (let i = 0; i < ring.length; i++) {
                if (!canPlaceForRatio(size.id, 0.025)) break;
                const prev = ring[(i - 1 + ring.length) % ring.length];
                const curr = ring[i];
                const next = ring[(i + 1) % ring.length];
                const u1x = prev.x - curr.x, u1y = prev.y - curr.y, l1 = Math.hypot(u1x, u1y);
                const u2x = next.x - curr.x, u2y = next.y - curr.y, l2 = Math.hypot(u2x, u2y);
                if (l1 <= 1e-10 || l2 <= 1e-10) continue;
                const bx = u1x / l1 + u2x / l2, by = u1y / l1 + u2y / l2;
                const bl = Math.hypot(bx, by);
                if (bl <= 1e-10) continue;
                const sinTheta = Math.abs((u1x / l1) * (by / bl) - (u1y / l1) * (bx / bl));
                if (sinTheta <= 0.05) continue;
                const offset = boundaryOffset / sinTheta;
                if (tryPlacePoint({ x: curr.x + (bx / bl) * offset, y: curr.y + (by / bl) * offset }, size, radius)) addedInRound++;
              }
            }
          }

          for (let g = 0; g < gridPool.length; g++) {
            const grid = gridPool[g];
            for (let i = 0; i < grid.length; i++) {
              if (!canPlaceForRatio(size.id, 0.025)) break;
              const vp = grid[i];
              if (vp.d + 1e-9 < req) continue;
              if (overlapsAny(vp, radius)) continue;
              commit(vp, size);
              addedInRound++;
            }
          }
        }
        if (addedInRound === 0) break;
      }

      // Step 2b: Tangent pocket refinement in deficit order
      for (const size of deficitOrderedSizes()) {
        if (!canPlaceForRatio(size.id, 0.025)) continue;
        const radius = diameter(size) / 2;
        const req = radius + edgeGap;
        const boundaryOffset = req + eps;
        const maxStonesForSize = stones.length + 20000;
        for (let i = 0; i < stones.length && stones.length < maxStonesForSize; i++) {
          if (!canPlaceForRatio(size.id, 0.025)) break;
          const a = stones[i];
          const ra = diameter(a) / 2;
          const R1 = ra + radius + gap + eps;

          const cx = Math.floor((a.x - minX) / cellSize), cy = Math.floor((a.y - minY) / cellSize);
          const searchSpan = Math.ceil((R1 + maxRadius + radius + gap + eps) / cellSize);
          for (let dy = -searchSpan; dy <= searchSpan; dy++) {
            for (let dx = -searchSpan; dx <= searchSpan; dx++) {
              const bucket = cells.get(cellKey(cx + dx, cy + dy));
              if (!bucket) continue;
              for (let k = 0; k < bucket.length; k++) {
                if (!canPlaceForRatio(size.id, 0.025)) break;
                const entry = bucket[k];
                if (entry.idx >= i) continue;
                const b = entry.stone;
                const rb = diameter(b) / 2;
                const R2 = rb + radius + gap + eps;
                const d = distance(a, b);
                if (d <= 1e-9 || d >= R1 + R2 || d <= Math.abs(R1 - R2)) continue;
                const ex = (b.x - a.x) / d, ey = (b.y - a.y) / d;
                const proj = (R1 * R1 - R2 * R2 + d * d) / (2 * d);
                const h2 = R1 * R1 - proj * proj;
                if (h2 < 0) continue;
                const h = Math.sqrt(h2);
                const mx = a.x + proj * ex, my = a.y + proj * ey;
                tryPlacePoint({ x: mx - h * ey, y: my + h * ex }, size, radius);
                if (canPlaceForRatio(size.id, 0.055)) tryPlacePoint({ x: mx + h * ey, y: my - h * ex }, size, radius);
              }
            }
          }

          const reach = R1 + boundaryOffset;
          for (let e = 0; e < edges.length && canPlaceForRatio(size.id, 0.055); e++) {
            const edge = edges[e];
            if (a.x < edge.minX - reach || a.x > edge.maxX + reach ||
                a.y < edge.minY - reach || a.y > edge.maxY + reach) continue;
            const px = a.x - edge.a.x, py = a.y - edge.a.y;
            const t = px * edge.tx + py * edge.ty;
            if (t < -R1 || t > edge.len + R1) continue;
            const signedPerp = px * (-edge.ty) + py * edge.tx;
            const sign = signedPerp >= 0 ? 1 : -1;
            const nxv = -edge.ty * sign, nyv = edge.tx * sign;
            const diff = Math.abs(signedPerp) - boundaryOffset;
            if (Math.abs(diff) > R1) continue;
            const along = Math.sqrt(Math.max(0, R1 * R1 - diff * diff));
            const baseX = edge.a.x + t * edge.tx + boundaryOffset * nxv;
            const baseY = edge.a.y + t * edge.ty + boundaryOffset * nyv;
            tryPlacePoint({ x: baseX + along * edge.tx, y: baseY + along * edge.ty }, size, radius);
            if (along > 1e-9 && canPlaceForRatio(size.id, 0.055)) {
              tryPlacePoint({ x: baseX - along * edge.tx, y: baseY - along * edge.ty }, size, radius);
            }
          }
        }
      }
    }

    return initialCount > 0 ? stones.slice(initialCount) : stones;
  }

  // Pass 1: initial randomized grid from largest to smallest size (default non-ratio path).
  for (const size of sorted) {
    const radius = diameter(size) / 2;
    const req = radius + edgeGap;
    for (let i = 0; i < initialGrid.length; i++) {
      const vp = initialGrid[i];
      if (vp.d + 1e-9 < req) continue;
      if (overlapsAny(vp, radius)) continue;
      commit(vp, size);
    }
  }

  // Refinement fills remaining pockets without moving or resizing any stone
  // placed in Pass 1: half-step grids, corner bisectors, and exact tangent pockets.
  if (refine) {
    const half = step / 2;
    const shiftedGrids = [
      filterGrid(candidates, half, half),
      filterGrid(candidates, half, 0),
      filterGrid(candidates, 0, half),
    ];
    const eps = 1e-5;
    const edges = [];
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len > 1e-10) {
          edges.push({
            a, tx: dx / len, ty: dy / len, len,
            minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x),
            minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y),
          });
        }
      }
    }

    for (const size of sorted) {
      const radius = diameter(size) / 2;
      const req = radius + edgeGap;
      const boundaryOffset = req + eps;

      // Corner bisector candidates tuck stones cleanly into acute tips before
      // shifted grid points can block the apex off-center.
      for (const ring of rings) {
        for (let i = 0; i < ring.length; i++) {
          const prev = ring[(i - 1 + ring.length) % ring.length];
          const curr = ring[i];
          const next = ring[(i + 1) % ring.length];
          const u1x = prev.x - curr.x, u1y = prev.y - curr.y, l1 = Math.hypot(u1x, u1y);
          const u2x = next.x - curr.x, u2y = next.y - curr.y, l2 = Math.hypot(u2x, u2y);
          if (l1 <= 1e-10 || l2 <= 1e-10) continue;
          const bx = u1x / l1 + u2x / l2, by = u1y / l1 + u2y / l2;
          const bl = Math.hypot(bx, by);
          if (bl <= 1e-10) continue;
          const sinTheta = Math.abs((u1x / l1) * (by / bl) - (u1y / l1) * (bx / bl));
          if (sinTheta <= 0.05) continue;
          const offset = boundaryOffset / sinTheta;
          tryPlacePoint({ x: curr.x + (bx / bl) * offset, y: curr.y + (by / bl) * offset }, size, radius);
        }
      }

      for (let g = 0; g < shiftedGrids.length; g++) {
        const grid = shiftedGrids[g];
        for (let i = 0; i < grid.length; i++) {
          const vp = grid[i];
          if (vp.d + 1e-9 < req) continue;
          if (overlapsAny(vp, radius)) continue;
          commit(vp, size);
        }
      }

      // Exact stone-stone and stone-edge tangent pockets around placed stones.
      const maxStonesForSize = stones.length + 20000;
      for (let i = 0; i < stones.length && stones.length < maxStonesForSize; i++) {
        const a = stones[i];
        const ra = diameter(a) / 2;
        const R1 = ra + radius + gap + eps;

        const cx = Math.floor((a.x - minX) / cellSize), cy = Math.floor((a.y - minY) / cellSize);
        const searchSpan = Math.ceil((R1 + maxRadius + radius + gap + eps) / cellSize);
        for (let dy = -searchSpan; dy <= searchSpan; dy++) {
          for (let dx = -searchSpan; dx <= searchSpan; dx++) {
            const bucket = cells.get(cellKey(cx + dx, cy + dy));
            if (!bucket) continue;
            for (let k = 0; k < bucket.length; k++) {
              const entry = bucket[k];
              if (entry.idx >= i) continue;
              const b = entry.stone;
              const rb = diameter(b) / 2;
              const R2 = rb + radius + gap + eps;
              const d = distance(a, b);
              if (d <= 1e-9 || d >= R1 + R2 || d <= Math.abs(R1 - R2)) continue;
              const ex = (b.x - a.x) / d, ey = (b.y - a.y) / d;
              const proj = (R1 * R1 - R2 * R2 + d * d) / (2 * d);
              const h2 = R1 * R1 - proj * proj;
              if (h2 < 0) continue;
              const h = Math.sqrt(h2);
              const mx = a.x + proj * ex, my = a.y + proj * ey;
              tryPlacePoint({ x: mx - h * ey, y: my + h * ex }, size, radius);
              tryPlacePoint({ x: mx + h * ey, y: my - h * ex }, size, radius);
            }
          }
        }

        const reach = R1 + boundaryOffset;
        for (let e = 0; e < edges.length; e++) {
          const edge = edges[e];
          if (a.x < edge.minX - reach || a.x > edge.maxX + reach ||
              a.y < edge.minY - reach || a.y > edge.maxY + reach) continue;
          const px = a.x - edge.a.x, py = a.y - edge.a.y;
          const t = px * edge.tx + py * edge.ty;
          if (t < -R1 || t > edge.len + R1) continue;
          const signedPerp = px * (-edge.ty) + py * edge.tx;
          const sign = signedPerp >= 0 ? 1 : -1;
          const nxv = -edge.ty * sign, nyv = edge.tx * sign;
          const diff = Math.abs(signedPerp) - boundaryOffset;
          if (Math.abs(diff) > R1) continue;
          const along = Math.sqrt(Math.max(0, R1 * R1 - diff * diff));
          const baseX = edge.a.x + t * edge.tx + boundaryOffset * nxv;
          const baseY = edge.a.y + t * edge.ty + boundaryOffset * nyv;
          tryPlacePoint({ x: baseX + along * edge.tx, y: baseY + along * edge.ty }, size, radius);
          if (along > 1e-9) tryPlacePoint({ x: baseX - along * edge.tx, y: baseY - along * edge.ty }, size, radius);
        }
      }
    }
  }
  return initialCount > 0 ? stones.slice(initialCount) : stones;
}

