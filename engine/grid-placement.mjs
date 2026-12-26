// All coordinates and diameters are in millimetres.
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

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
    const length2 = dx * dx + dy * dy;
    const t = length2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2)) : 0;
    nearest = Math.min(nearest, distance(p, { x: a.x + t * dx, y: a.y + t * dy }));
  }
  return nearest;
}

const orient = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

function segmentsIntersect(a, b, c, d) {
  const on = (p, q, r) =>
    Math.abs(orient(p, q, r)) <= 1e-10 &&
    r.x >= Math.min(p.x, q.x) - 1e-10 &&
    r.x <= Math.max(p.x, q.x) + 1e-10 &&
    r.y >= Math.min(p.y, q.y) - 1e-10 &&
    r.y <= Math.max(p.y, q.y) + 1e-10;
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b)) return true;
  return (
    ((o1 > 1e-10 && o2 < -1e-10) || (o1 < -1e-10 && o2 > 1e-10)) &&
    ((o3 > 1e-10 && o4 < -1e-10) || (o3 < -1e-10 && o4 > 1e-10))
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
        if (!(j === i + 1 || (i === 0 && j === ring.length - 1)) && segmentsIntersect(a, b, ring[j], ring[(j + 1) % ring.length])) {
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
 * Places one fixed stone size on a regular square ('grid') or staggered hexagonal ('honeycomb') lattice.
 * Coordinates and diameters are in millimetres.
 */
export function placeGridStones({
  outer,
  holes = [],
  size,
  gap,
  edgeGap = 0,
  gapBasis,
  pattern = 'grid',
}) {
  if (!Array.isArray(outer) || outer.length < 3 || !Array.isArray(holes) || holes.some((r) => !Array.isArray(r) || r.length < 3)) {
    throw new Error('Invalid polygon');
  }
  if ([outer, ...holes].some((r) => r.some((p) => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y)))) {
    throw new Error('Invalid coordinates');
  }
  const clean = (ring) =>
    ring.length > 3 && distance(ring[0], ring[ring.length - 1]) <= 1e-10 ? ring.slice(0, -1) : ring;
  outer = clean(outer);
  holes = holes.map(clean);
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
  if (!['stone', 'hole'].includes(gapBasis)) {
    throw new Error('Choose stone or hole gap basis');
  }
  if (!['grid', 'honeycomb'].includes(pattern)) {
    throw new Error('Choose grid or honeycomb pattern');
  }
  if (![gap, edgeGap].every(Number.isFinite) || gap < 0 || edgeGap < 0) {
    throw new Error('Invalid settings');
  }

  const diameter = gapBasis === 'stone' ? size.stoneDiameter : size.holeDiameter;
  const pitch = diameter + gap;
  if (!Number.isFinite(pitch) || pitch <= 0) throw new Error('Invalid spacing');

  const xs = outer.map((p) => p.x);
  const ys = outer.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const dx = pitch;
  const dy = pattern === 'honeycomb' ? pitch * (Math.sqrt(3) / 2) : pitch;

  const cols = Math.floor((maxX - minX) / dx) + 1;
  const rows = Math.floor((maxY - minY) / dy) + 1;
  if (cols * rows > 200000) throw new Error('Candidate limit exceeded');

  // Center the lattice inside the bounding box so symmetric shapes stay visually centered
  const spanX = (cols - 1) * dx;
  const spanY = (rows - 1) * dy;
  const startX = minX + (maxX - minX - spanX) / 2;
  const startY = minY + (maxY - minY - spanY) / 2;

  const radius = diameter / 2;
  const boundaryReq = radius + edgeGap;
  const rings = [outer, ...holes];
  const stones = [];

  for (let row = 0; row < rows; row++) {
    const shift = pattern === 'honeycomb' && row % 2 === 1 ? dx / 2 : 0;
    const y = startY + row * dy;
    for (let col = 0; col < cols; col++) {
      const x = startX + col * dx + shift;
      const pt = { x, y };
      if (!inside(pt, outer) || holes.some((h) => inside(pt, h))) continue;
      if (rings.some((ring) => edgeDistance(pt, ring) + 1e-9 < boundaryReq)) continue;
      stones.push({
        ...pt,
        id: size.id,
        stoneDiameter: size.stoneDiameter,
        holeDiameter: size.holeDiameter,
      });
    }
  }

  return stones;
}
