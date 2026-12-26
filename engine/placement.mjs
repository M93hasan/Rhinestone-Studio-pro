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

/**
 * Natural mixed greedy placement with tangent-pocket gap filling.
 * gapBasis must be explicitly selected ('stone' or 'hole').
 * Stone diameters are never modified and previously placed stones are never moved.
 */
export function placeStones({ outer, holes = [], sizes, gap, edgeGap = 0, gapBasis, step = 0.5, seed = 1, refine = true }) {
  if (!Array.isArray(outer) || outer.length < 3 || !Array.isArray(holes) || holes.some(r => !Array.isArray(r) || r.length < 3)) throw new Error('Invalid polygon');
  if ([outer, ...holes].some(r => r.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y)))) throw new Error('Invalid coordinates');
  // Accept the common explicit closing point, without mutating caller data.
  const unclose = ring => ring.length > 3 && distance(ring[0], ring[ring.length - 1]) <= 1e-10 ? ring.slice(0, -1) : ring;
  outer = unclose(outer);
  holes = holes.map(unclose);
  validateRings(outer, holes);
  if (!Array.isArray(sizes) || sizes.length === 0 || sizes.some(s => !s.id || !Number.isFinite(s.stoneDiameter) || s.stoneDiameter <= 0 || !Number.isFinite(s.holeDiameter) || s.holeDiameter <= 0)) throw new Error('Invalid sizes');
  if (!['stone', 'hole'].includes(gapBasis)) throw new Error('Choose stone or hole gap basis');
  if (![gap, edgeGap, step, seed].every(Number.isFinite) || gap < 0 || edgeGap < 0 || step <= 0) throw new Error('Invalid settings');
  const xs = outer.map(p => p.x), ys = outer.map(p => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const nx = Math.floor((maxX - minX) / step) + 1, ny = Math.floor((maxY - minY) / step) + 1;
  if (nx * ny > 200000) throw new Error('Candidate limit exceeded; increase step');
  let state = seed >>> 0;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  const candidates = [];
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) candidates.push({ x: minX + x * step, y: minY + y * step });
  for (let i = candidates.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [candidates[i], candidates[j]] = [candidates[j], candidates[i]]; }
  const diameter = s => gapBasis === 'stone' ? s.stoneDiameter : s.holeDiameter;
  const sorted = [...sizes].sort((a, b) => diameter(b) - diameter(a));
  const minRadius = diameter(sorted[sorted.length - 1]) / 2;
  const rings = [outer, ...holes];
  const stones = [];
  // One cell covers the largest possible exclusion distance. Only nearby
  // cells can contain a stone that overlaps the candidate.
  const cellSize = diameter(sorted[0]) + gap;
  const cells = new Map();
  const cellKey = (x, y) => `${x},${y}`;

  const boundaryClearance = (p) => {
    if (p.x < minX + minRadius + edgeGap - 1e-9 || p.x > maxX - minRadius - edgeGap + 1e-9 ||
        p.y < minY + minRadius + edgeGap - 1e-9 || p.y > maxY - minRadius - edgeGap + 1e-9) {
      return -1;
    }
    if (!inside(p, outer) || holes.some(r => inside(p, r))) return -1;
    let nearest = Infinity;
    for (const r of rings) {
      nearest = Math.min(nearest, edgeDistance(p, r));
    }
    return nearest;
  };

  const tryPlace = (p, size, knownBoundaryDist) => {
    const radius = diameter(size) / 2;
    const reqEdge = radius + edgeGap;
    const bDist = knownBoundaryDist !== undefined ? knownBoundaryDist : boundaryClearance(p);
    if (bDist + 1e-9 < reqEdge) return false;
    const cx = Math.floor((p.x - minX) / cellSize), cy = Math.floor((p.y - minY) / cellSize);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const neighbours = cells.get(cellKey(cx + dx, cy + dy));
      if (!neighbours) continue;
      for (const s of neighbours) {
        if (distance(p, s) + 1e-9 < radius + diameter(s) / 2 + gap) return false;
      }
    }
    const stone = { x: p.x, y: p.y, id: size.id, stoneDiameter: size.stoneDiameter, holeDiameter: size.holeDiameter };
    stones.push(stone);
    const key = cellKey(cx, cy);
    let bucket = cells.get(key);
    if (!bucket) { bucket = []; cells.set(key, bucket); }
    bucket.push(stone);
    return true;
  };

  const runGridPass = (pts) => {
    // Compute interior boundary distance once per grid point instead of repeating per stone size.
    const validPts = [];
    for (const p of pts) {
      const bDist = boundaryClearance(p);
      if (bDist + 1e-9 >= minRadius + edgeGap) validPts.push({ p, bDist });
    }
    for (const size of sorted) {
      for (const item of validPts) {
        tryPlace(item.p, size, item.bDist);
      }
    }
  };

  // Pass 1: original shuffled grid (kept identical when refine=false).
  runGridPass(candidates);

  if (refine) {
    // Pass 2: half-step shifted grids cover points falling between initial grid samples.
    runGridPass(candidates.map(p => ({ x: p.x + step / 2, y: p.y + step / 2 })));
    runGridPass(candidates.map(p => ({ x: p.x + step / 2, y: p.y })));
    runGridPass(candidates.map(p => ({ x: p.x, y: p.y + step / 2 })));

    // Pass 3: geometric tangent-pocket gap filling around already placed stones.
    // Finds exact analytical pockets between nearby pairs of stones (especially
    // large stones) and probes 8 tangent directions around each stone so smaller
    // selected stones can fill suitable gaps without moving or resizing anything.
    const epsPad = 1e-5;
    const ringDirs = Array.from({ length: 8 }, (_, k) => {
      const a = (k * Math.PI) / 4;
      return [Math.cos(a), Math.sin(a)];
    });
    for (let round = 0; round < 2; round++) {
      let addedInRound = 0;
      const snapshotLen = stones.length;
      for (const size of sorted) {
        const r = diameter(size) / 2;
        for (let i = 0; i < snapshotLen; i++) {
          const a = stones[i];
          const ra = diameter(a) / 2;
          const da = ra + r + gap + epsPad;
          const cx = Math.floor((a.x - minX) / cellSize);
          const cy = Math.floor((a.y - minY) / cellSize);

          // 3a. Exact two-stone tangent pockets & midpoints against nearby stones.
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const neighbours = cells.get(cellKey(cx + dx, cy + dy));
            if (!neighbours) continue;
            for (const b of neighbours) {
              if (b === a) continue;
              // Process each unordered pair once deterministically.
              if (b.x < a.x || (b.x === a.x && b.y <= a.y)) continue;
              const D = distance(a, b);
              if (D <= 1e-9) continue;
              const rb = diameter(b) / 2;
              const db = rb + r + gap + epsPad;
              if (D < da + db && D > Math.abs(da - db)) {
                const x = (da * da - db * db + D * D) / (2 * D);
                const hSq = da * da - x * x;
                if (hSq >= 0) {
                  const h = Math.sqrt(hSq);
                  const ux = (b.x - a.x) / D;
                  const uy = (b.y - a.y) / D;
                  const mx = a.x + x * ux;
                  const my = a.y + x * uy;
                  if (tryPlace({ x: mx - h * uy, y: my + h * ux }, size)) addedInRound++;
                  if (h > 1e-6 && tryPlace({ x: mx + h * uy, y: my - h * ux }, size)) addedInRound++;
                }
              } else if (D >= da + db && D <= da + db + diameter(size)) {
                if (tryPlace({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, size)) addedInRound++;
              }
            }
          }

          // 3b. Tangent ring around stone `a` (tucks smaller stones near borders & holes).
          for (const [ux, uy] of ringDirs) {
            if (tryPlace({ x: a.x + ux * da, y: a.y + uy * da }, size)) addedInRound++;
          }
        }
      }
      if (addedInRound === 0) break;
    }
  }

  return stones;
}
