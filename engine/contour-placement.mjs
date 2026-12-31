import { diameterFor } from './geometry.mjs';
// All coordinates and diameters are in millimetres.
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function signedArea(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

function inside(point, ring) {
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

function edgeDistance(p, ring) {
  let nearest = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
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

function validatePolygon(outer, holes) {
  const rings = [outer, ...holes];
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
}

/**
 * Builds an offset polyline for a closed polygon ring.
 * inward=true shifts toward the interior of `ring`; inward=false shifts outward (for holes).
 */
function buildOffsetRing(ring, offsetDistance, inward) {
  const ccw = signedArea(ring) > 0;
  // For a CCW ring in standard coords, left normal (-dy, dx) points inward.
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
      // Smoothly bevel/arc around reflex outer corners (e.g. around hole vertices).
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

/**
 * Places one fixed stone size strictly inside the shape along the inset outer
 * boundary and outset hole boundaries (Sınır Takibi / Contour Follow).
 * All coordinates and diameters are in millimetres.
 */
export function placeContourStones({
  outer,
  holes = [],
  size,
  gap,
  edgeGap = 0,
  gapBasis,
  rings = 1,
}) {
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
  const unclose = (ring) =>
    ring.length > 3 && distance(ring[0], ring[ring.length - 1]) <= 1e-10 ? ring.slice(0, -1) : ring;
  outer = unclose(outer);
  holes = holes.map(unclose);
  validatePolygon(outer, holes);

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
  if (!['stone', 'hole', 'both'].includes(gapBasis)) {
    throw new Error('Choose stone, hole or both gap basis');
  }
  if (
    ![gap, edgeGap].every(Number.isFinite) ||
    gap < 0 ||
    edgeGap < 0 ||
    !Number.isInteger(rings) ||
    rings < 1 ||
    rings > 10
  ) {
    throw new Error('Invalid settings');
  }

  const diameter = diameterFor(size,gapBasis);
  const minDistance = diameter + gap;
  const radius = diameter / 2;
  const boundaryReq = radius + edgeGap;
  const allBoundaryRings = [outer, ...holes];

  const stones = [];
  const cells = new Map();
  const cellKey = (x, y) => `${x},${y}`;

  const tryPlace = (pt) => {
    if (!inside(pt, outer) || holes.some((h) => inside(pt, h))) return false;
    for (const r of allBoundaryRings) {
      if (edgeDistance(pt, r) + 1e-9 < boundaryReq) return false;
    }
    const cx = Math.floor(pt.x / minDistance);
    const cy = Math.floor(pt.y / minDistance);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = cells.get(cellKey(cx + dx, cy + dy));
        if (!bucket) continue;
        for (const prev of bucket) {
          if (distance(prev, pt) + 1e-9 < minDistance) return false;
        }
      }
    }
    const stone = {
      x: pt.x,
      y: pt.y,
      id: size.id,
      stoneDiameter: size.stoneDiameter,
      holeDiameter: size.holeDiameter,
    };
    stones.push(stone);
    const key = cellKey(cx, cy);
    let bucket = cells.get(key);
    if (!bucket) {
      bucket = [];
      cells.set(key, bucket);
    }
    bucket.push(stone);
    return true;
  };

  const sampleClosedPolyline = (pts) => {
    if (pts.length < 3) return;
    const segments = [];
    let totalLength = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const len = distance(a, b);
      if (len < 1e-9) continue;
      segments.push({ a, b, start: totalLength, length: len });
      totalLength += len;
    }
    if (totalLength < 1e-6 || segments.length === 0) return;

    const pointAt = (pos) => {
      const wrapped = ((pos % totalLength) + totalLength) % totalLength;
      const seg = segments.find((s) => wrapped <= s.start + s.length + 1e-10) ?? segments[segments.length - 1];
      const t = Math.max(0, Math.min(1, (wrapped - seg.start) / seg.length));
      return { x: seg.a.x + (seg.b.x - seg.a.x) * t, y: seg.a.y + (seg.b.y - seg.a.y) * t };
    };

    const count = Math.floor(totalLength / minDistance);
    if (count > 20000) throw new Error('Candidate limit exceeded');
    if (count === 0) {
      tryPlace(pointAt(0));
      return;
    }

    const spacing = totalLength / count;
    for (let i = 0; i < count; i++) {
      tryPlace(pointAt(i * spacing));
    }
    // Fine refinement pass to fill valid pockets near folded sharp corners.
    const probeStep = spacing / 4;
    const probes = Math.floor(totalLength / probeStep);
    for (let i = 1; i <= probes; i++) {
      if (i % 4 === 0) continue;
      tryPlace(pointAt(i * probeStep));
    }
  };

  const epsPad = 1e-4;
  for (let ringIdx = 0; ringIdx < rings; ringIdx++) {
    const offset = boundaryReq + epsPad + ringIdx * minDistance;
    sampleClosedPolyline(buildOffsetRing(outer, offset, true));
    for (const hole of holes) {
      sampleClosedPolyline(buildOffsetRing(hole, offset, false));
    }
  }

  return stones;
}
