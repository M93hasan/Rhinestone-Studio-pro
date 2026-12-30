// Shared 2D geometry, validation, and spatial-hash helpers (all units in mm).

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function signedArea(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export function inside(point, ring) {
  let result = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (
      (a.y > point.y) !== (b.y > point.y) &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    ) {
      result = !result;
    }
  }
  return result;
}

export function edgeDistance(p, ring) {
  let nearest = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length2 = dx * dx + dy * dy;
    const t = length2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2)) : 0;
    nearest = Math.min(nearest, distance(p, { x: a.x + t * dx, y: a.y + t * dy }));
  }
  return nearest;
}

export function openPolylineDistance(p, points) {
  let nearest = Infinity;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length2 = dx * dx + dy * dy;
    const t = length2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2)) : 0;
    nearest = Math.min(nearest, distance(p, { x: a.x + t * dx, y: a.y + t * dy }));
  }
  return nearest;
}

const orient = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

function segmentsIntersect(a, b, c, d) {
  const eps = 1e-10;
  const on = (p, q, r) =>
    Math.abs(orient(p, q, r)) <= eps &&
    r.x >= Math.min(p.x, q.x) - eps &&
    r.x <= Math.max(p.x, q.x) + eps &&
    r.y >= Math.min(p.y, q.y) - eps &&
    r.y <= Math.max(p.y, q.y) + eps;
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b)) return true;
  return (
    ((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) &&
    ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))
  );
}

export function uncloseRing(ring) {
  return ring.length > 3 && distance(ring[0], ring[ring.length - 1]) <= 1e-10
    ? ring.slice(0, -1)
    : ring;
}

export function validateAndNormalizePolygon(outer, holes = []) {
  if (
    !Array.isArray(outer) ||
    outer.length < 3 ||
    !Array.isArray(holes) ||
    holes.some((r) => !Array.isArray(r) || r.length < 3)
  ) {
    throw new Error('Invalid polygon');
  }
  if ([outer, ...holes].some((r) => r.some((p) => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y)))) {
    throw new Error('Invalid coordinates');
  }
  const cleanOuter = uncloseRing(outer);
  const cleanHoles = holes.map(uncloseRing);
  const rings = [cleanOuter, ...cleanHoles];
  if (rings.reduce((sum, ring) => sum + ring.length, 0) > 2000) {
    throw new Error('Polygon vertex limit exceeded');
  }
  for (const ring of rings) {
    let area2 = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      if (distance(a, b) <= 1e-10) throw new Error('Duplicate polygon vertex');
      const c = ring[(i + 2) % ring.length];
      if (Math.abs(orient(a, b, c)) <= 1e-10 && (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0) {
        throw new Error('Overlapping polygon edges');
      }
      area2 += a.x * b.y - b.x * a.y;
      for (let j = i + 1; j < ring.length; j++) {
        if (
          !(j === i + 1 || (i === 0 && j === ring.length - 1)) &&
          segmentsIntersect(a, b, ring[j], ring[(j + 1) % ring.length])
        ) {
          throw new Error('Self-intersecting polygon');
        }
      }
    }
    if (Math.abs(area2) <= 1e-10) throw new Error('Degenerate polygon');
  }
  for (let i = 0; i < rings.length; i++) {
    for (let j = i + 1; j < rings.length; j++) {
      const r1 = rings[i];
      const r2 = rings[j];
      for (let a = 0; a < r1.length; a++) {
        for (let b = 0; b < r2.length; b++) {
          if (segmentsIntersect(r1[a], r1[(a + 1) % r1.length], r2[b], r2[(b + 1) % r2.length])) {
            throw new Error('Polygon boundaries intersect');
          }
        }
      }
      if (i === 0 ? !inside(r2[0], r1) : inside(r1[0], r2) || inside(r2[0], r1)) {
        throw new Error('Invalid polygon holes');
      }
    }
  }
  return { outer: cleanOuter, holes: cleanHoles };
}

export function validateSize(size) {
  if (
    !size ||
    typeof size.id !== 'string' ||
    !size.id ||
    !Number.isFinite(size.stoneDiameter) ||
    size.stoneDiameter <= 0 ||
    !Number.isFinite(size.holeDiameter) ||
    size.holeDiameter <= 0
  ) {
    throw new Error('Invalid size');
  }
}

export function validateSizes(sizes) {
  if (!Array.isArray(sizes) || sizes.length === 0) throw new Error('Invalid sizes');
  for (const s of sizes) {
    if (
      !s ||
      typeof s.id !== 'string' ||
      !s.id ||
      !Number.isFinite(s.stoneDiameter) ||
      s.stoneDiameter <= 0 ||
      !Number.isFinite(s.holeDiameter) ||
      s.holeDiameter <= 0
    ) {
      throw new Error('Invalid sizes');
    }
  }
}

export function validateGapBasis(gapBasis) {
  if (!['stone', 'hole', 'both'].includes(gapBasis)) {
    throw new Error('Choose stone, hole or both gap basis');
  }
}

// Both physical stones and laser paths must fit. Keep the original fields for output.
export const diameterFor = (size, gapBasis) => gapBasis === 'both'
  ? Math.max(size.stoneDiameter, size.holeDiameter)
  : gapBasis === 'stone' ? size.stoneDiameter : size.holeDiameter;

export function createRng(seed) {
  let state = (Math.trunc(seed) || 1) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function shuffleInPlace(array, rng) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

export function polygonBounds(outer) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of outer) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };
}

export function createPlacementContext({ outer, holes, gap, edgeGap, gapBasis, cellSize }) {
  const rings = [outer, ...holes];
  const bounds = polygonBounds(outer);
  const cells = new Map();
  const stones = [];
  const key = (cx, cy) => `${cx},${cy}`;

  const minBoundaryDistance = (p) => {
    let nearest = Infinity;
    for (let i = 0; i < rings.length; i++) {
      const d = edgeDistance(p, rings[i]);
      if (d < nearest) nearest = d;
    }
    return nearest;
  };

  const isInsideWithEdgeGap = (p, radius) => {
    const req = radius + edgeGap;
    if (
      p.x < bounds.minX + req - 1e-9 ||
      p.x > bounds.maxX - req + 1e-9 ||
      p.y < bounds.minY + req - 1e-9 ||
      p.y > bounds.maxY - req + 1e-9
    ) {
      return false;
    }
    if (!inside(p, outer) || holes.some((h) => inside(p, h))) return false;
    return minBoundaryDistance(p) + 1e-9 >= req;
  };

  const overlapsAny = (p, radius, extraGapFn) => {
    const cx = Math.floor((p.x - bounds.minX) / cellSize);
    const cy = Math.floor((p.y - bounds.minY) / cellSize);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const bucket = cells.get(key(cx + dx, cy + dy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const existing = bucket[i];
          const extra = extraGapFn ? extraGapFn(p, existing) : 0;
          const minDist = radius + diameterFor(existing, gapBasis) / 2 + gap + extra;
          if (distance(p, existing) + 1e-9 < minDist) return true;
        }
      }
    }
    return false;
  };

  const commit = (p, size, extraMeta) => {
    const stone = {
      x: p.x,
      y: p.y,
      id: size.id,
      stoneDiameter: size.stoneDiameter,
      holeDiameter: size.holeDiameter,
      ...(extraMeta ?? {}),
    };
    stones.push(stone);
    const cx = Math.floor((p.x - bounds.minX) / cellSize);
    const cy = Math.floor((p.y - bounds.minY) / cellSize);
    const k = key(cx, cy);
    let bucket = cells.get(k);
    if (!bucket) {
      bucket = [];
      cells.set(k, bucket);
    }
    bucket.push(stone);
    return stone;
  };

  return {
    bounds,
    stones,
    minBoundaryDistance,
    isInsideWithEdgeGap,
    overlapsAny,
    commit,
  };
}

export function buildOffsetRing(ring, offsetDistance, inward) {
  const ccw = signedArea(ring) > 0;
  const normalSign = (ccw ? 1 : -1) * (inward ? 1 : -1);
  const n = ring.length;
  const edgeNormals = [];
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    edgeNormals.push({ x: (-dy / len) * normalSign, y: (dx / len) * normalSign });
  }

  const result = [];
  const miterLimit = 2.2;
  for (let i = 0; i < n; i++) {
    const prevIdx = (i - 1 + n) % n;
    const p = ring[i];
    const n1 = edgeNormals[prevIdx];
    const n2 = edgeNormals[i];
    const p1 = { x: p.x + n1.x * offsetDistance, y: p.y + n1.y * offsetDistance };
    const p2 = { x: p.x + n2.x * offsetDistance, y: p.y + n2.y * offsetDistance };
    const dot = n1.x * n2.x + n1.y * n2.y;
    const denom = 1 + dot;
    const crossN = n1.x * n2.y - n1.y * n2.x;
    const isConvexTurn = crossN * normalSign > 0;

    if (denom > 1e-6) {
      const scale = offsetDistance / denom;
      const mx = p.x + (n1.x + n2.x) * scale;
      const my = p.y + (n1.y + n2.y) * scale;
      const miterLen = Math.hypot(mx - p.x, my - p.y);
      if (miterLen <= offsetDistance * miterLimit) {
        result.push({ x: mx, y: my });
        continue;
      }
    }

    if (isConvexTurn) {
      const a1 = Math.atan2(n1.y, n1.x);
      let da = Math.atan2(n2.y, n2.x) - a1;
      if (normalSign > 0 && da < 0) da += Math.PI * 2;
      if (normalSign < 0 && da > 0) da -= Math.PI * 2;
      const steps = Math.max(2, Math.ceil(Math.abs(da) / (Math.PI / 8)));
      for (let s = 0; s <= steps; s++) {
        const ang = a1 + (da * s) / steps;
        result.push({
          x: p.x + Math.cos(ang) * offsetDistance,
          y: p.y + Math.sin(ang) * offsetDistance,
        });
      }
    } else {
      result.push(p1, p2);
    }
  }

  const cleaned = [];
  for (const pt of result) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || distance(prev, pt) > 1e-7) cleaned.push(pt);
  }
  if (cleaned.length > 2 && distance(cleaned[0], cleaned[cleaned.length - 1]) <= 1e-7) {
    cleaned.pop();
  }
  return cleaned;
}

export function buildOpenOffsetPolyline(points, offsetDistance, side = 1) {
  if (points.length < 2) return [];
  const segNormals = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len <= 1e-10) continue;
    segNormals.push({
      a,
      b,
      nx: (-dy / len) * side,
      ny: (dx / len) * side,
    });
  }
  if (segNormals.length === 0) return [];

  const result = [];
  const first = segNormals[0];
  result.push({ x: first.a.x + first.nx * offsetDistance, y: first.a.y + first.ny * offsetDistance });

  const miterLimit = 2.2;
  for (let i = 1; i < segNormals.length; i++) {
    const prevSeg = segNormals[i - 1];
    const currSeg = segNormals[i];
    const p = currSeg.a;
    const n1 = { x: prevSeg.nx, y: prevSeg.ny };
    const n2 = { x: currSeg.nx, y: currSeg.ny };
    const dot = n1.x * n2.x + n1.y * n2.y;
    const denom = 1 + dot;
    const crossN = n1.x * n2.y - n1.y * n2.x;
    const isOuterCorner = crossN * side < 0;

    if (denom > 1e-6) {
      const scale = offsetDistance / denom;
      const mx = p.x + (n1.x + n2.x) * scale;
      const my = p.y + (n1.y + n2.y) * scale;
      const miterLen = Math.hypot(mx - p.x, my - p.y);
      if (miterLen <= offsetDistance * miterLimit) {
        result.push({ x: mx, y: my });
        continue;
      }
    }

    if (isOuterCorner) {
      const a1 = Math.atan2(n1.y, n1.x);
      let da = Math.atan2(n2.y, n2.x) - a1;
      if (side > 0 && da > 0) da -= Math.PI * 2;
      if (side < 0 && da < 0) da += Math.PI * 2;
      const steps = Math.max(2, Math.ceil(Math.abs(da) / (Math.PI / 8)));
      for (let s = 0; s <= steps; s++) {
        const ang = a1 + (da * s) / steps;
        result.push({
          x: p.x + Math.cos(ang) * offsetDistance,
          y: p.y + Math.sin(ang) * offsetDistance,
        });
      }
    } else {
      result.push(
        { x: p.x + n1.x * offsetDistance, y: p.y + n1.y * offsetDistance },
        { x: p.x + n2.x * offsetDistance, y: p.y + n2.y * offsetDistance },
      );
    }
  }

  const last = segNormals[segNormals.length - 1];
  result.push({ x: last.b.x + last.nx * offsetDistance, y: last.b.y + last.ny * offsetDistance });

  const cleaned = [];
  for (const pt of result) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || distance(prev, pt) > 1e-7) cleaned.push(pt);
  }
  return cleaned;
}
