import {
  buildOffsetRing,
  buildOpenOffsetPolyline,
  diameterFor,
  distance,
  edgeDistance,
  openPolylineDistance,
  validateGapBasis,
  validateSize,
} from './geometry.mjs';

function cleanPolyline(points, closed) {
  const cleaned = [];
  for (const p of points) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || distance(p, prev) > 1e-6) cleaned.push({ x: p.x, y: p.y });
  }
  if (closed && cleaned.length > 2 && distance(cleaned[0], cleaned[cleaned.length - 1]) <= 1e-6) {
    cleaned.pop();
  }
  return cleaned;
}

function sampleOffsetPolyline(pts, closed, minDistance, attemptFn) {
  if (closed ? pts.length < 3 : pts.length < 2) return;
  const segments = [];
  let totalLength = 0;
  const segCount = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const len = distance(a, b);
    if (len < 1e-9 || !Number.isFinite(len)) continue;
    segments.push({ a, b, start: totalLength, length: len });
    totalLength += len;
  }
  if (totalLength < 1e-6 || segments.length === 0) return;

  const pointAt = (pos) => {
    const wrapped = closed ? ((pos % totalLength) + totalLength) % totalLength : Math.max(0, Math.min(totalLength, pos));
    const seg = segments.find((s) => wrapped <= s.start + s.length + 1e-10) ?? segments[segments.length - 1];
    const t = Math.max(0, Math.min(1, (wrapped - seg.start) / seg.length));
    return { x: seg.a.x + (seg.b.x - seg.a.x) * t, y: seg.a.y + (seg.b.y - seg.a.y) * t };
  };

  const count = closed ? Math.floor((totalLength + 1e-9) / minDistance) : Math.floor((totalLength + 1e-9) / minDistance) + 1;
  if (count > 20000) throw new Error('Candidate limit exceeded');
  if (count <= 0) {
    attemptFn(pointAt(0));
    return;
  }

  const spacing = closed ? totalLength / count : minDistance;
  for (let i = 0; i < count; i++) {
    const pos = closed ? (i * spacing) % totalLength : Math.min(totalLength, i * spacing);
    attemptFn(pointAt(pos));
  }

  // Probe fractional positions to tuck stones neatly around sharp turns without collisions.
  const probeStep = Math.max(0.15, spacing / 4);
  const probes = Math.floor(totalLength / probeStep);
  for (let i = 1; i <= probes; i++) {
    if (i % 4 === 0) continue;
    const pos = i * probeStep;
    if (closed && pos >= totalLength - 1e-9) break;
    if (!closed && pos > totalLength + 1e-9) break;
    attemptFn(pointAt(pos));
  }
}

/**
 * Çift Çizgi Takibi:
 * Açık veya kapalı çizginin tek ya da iki yanında paralel taş sıraları oluşturur.
 * Dar köşelerde ve karşılıklı sıraların birbirine yaklaştığı noktalarda çakışmayı önler.
 */
export function placeDoubleLine({
  rings,
  size,
  gap,
  gapBasis,
  lineOffset = 1.0,
  side = 'both',
}) {
  if (!Array.isArray(rings) || rings.length === 0) throw new Error('Invalid lines');
  validateSize(size);
  validateGapBasis(gapBasis);
  if (!['both', 'left', 'right'].includes(side)) throw new Error('Invalid double line side');
  if (![gap, lineOffset].every(Number.isFinite) || gap < 0 || lineOffset < 0) {
    throw new Error('Invalid settings');
  }

  const diameter = diameterFor(size, gapBasis);
  const radius = diameter / 2;
  const centerOffset = radius + lineOffset;
  const minDistance = diameter + gap;

  const stones = [];
  const cells = new Map();
  const key = (cx, cy) => `${cx},${cy}`;

  const tryPlaceOnRing = (pt, sourcePoints, isClosed) => {
    // Never let sharp inner-corner miter loops bring a stone closer to the centerline than requested.
    const distToCenterline = isClosed
      ? edgeDistance(pt, sourcePoints)
      : openPolylineDistance(pt, sourcePoints);
    if (distToCenterline + 1e-5 < centerOffset) return false;

    const cx = Math.floor(pt.x / minDistance);
    const cy = Math.floor(pt.y / minDistance);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = cells.get(key(cx + dx, cy + dy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          if (distance(pt, bucket[i]) + 1e-9 < minDistance) return false;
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
    const k = key(cx, cy);
    let bucket = cells.get(k);
    if (!bucket) {
      bucket = [];
      cells.set(k, bucket);
    }
    bucket.push(stone);
    return true;
  };

  for (const ring of rings) {
    const cleaned = cleanPolyline(ring.points, Boolean(ring.closed));
    if (ring.closed ? cleaned.length < 3 : cleaned.length < 2) continue;

    if (ring.closed) {
      if (side === 'left' || side === 'both') {
        const innerOffset = buildOffsetRing(cleaned, centerOffset, true);
        sampleOffsetPolyline(innerOffset, true, minDistance, (pt) => tryPlaceOnRing(pt, cleaned, true));
      }
      if (side === 'right' || side === 'both') {
        const outerOffset = buildOffsetRing(cleaned, centerOffset, false);
        sampleOffsetPolyline(outerOffset, true, minDistance, (pt) => tryPlaceOnRing(pt, cleaned, true));
      }
    } else {
      if (side === 'left' || side === 'both') {
        const leftOffset = buildOpenOffsetPolyline(cleaned, centerOffset, 1);
        sampleOffsetPolyline(leftOffset, false, minDistance, (pt) => tryPlaceOnRing(pt, cleaned, false));
      }
      if (side === 'right' || side === 'both') {
        const rightOffset = buildOpenOffsetPolyline(cleaned, centerOffset, -1);
        sampleOffsetPolyline(rightOffset, false, minDistance, (pt) => tryPlaceOnRing(pt, cleaned, false));
      }
    }
  }

  return stones;
}
