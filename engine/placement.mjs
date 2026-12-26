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

/** Experimental greedy placement. gapBasis must be explicitly selected. */
export function placeStones({ outer, holes = [], sizes, gap, edgeGap = 0, gapBasis, step = 0.5, seed = 1, refine = true }) {
  if (!Array.isArray(outer) || outer.length < 3 || !Array.isArray(holes) || holes.some(r => !Array.isArray(r) || r.length < 3)) throw new Error('Invalid polygon');
  if ([outer, ...holes].some(r => r.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y)))) throw new Error('Invalid coordinates');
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
  const stones = [];
  // One cell covers the largest possible exclusion distance. Only nearby
  // cells can contain a stone that overlaps the candidate.
  const cellSize = diameter(sorted[0]) + gap;
  const cells = new Map();
  const cellKey = (x, y) => `${x},${y}`;
  // A shifted second grid checks spaces that fall between the initial grid
  // points, without moving or resizing any stone already placed.
  const passes = [candidates];
  if (refine) passes.push(candidates.map(p => ({x: p.x + step / 2, y: p.y + step / 2})));
  for (const pass of passes) for (const size of sorted) {
    const radius = diameter(size) / 2;
    for (const p of pass) {
      if (!inside(p, outer) || holes.some(r => inside(p, r))) continue;
      if ([outer, ...holes].some(r => edgeDistance(p, r) + 1e-9 < radius + edgeGap)) continue;
      const cx = Math.floor((p.x - minX) / cellSize), cy = Math.floor((p.y - minY) / cellSize);
      let overlaps = false;
      for (let dy = -1; dy <= 1 && !overlaps; dy++) for (let dx = -1; dx <= 1 && !overlaps; dx++) {
        const neighbours = cells.get(cellKey(cx + dx, cy + dy)) ?? [];
        overlaps = neighbours.some(s => distance(p, s) + 1e-9 < radius + diameter(s) / 2 + gap);
      }
      if (overlaps) continue;
      const stone = { x: p.x, y: p.y, id: size.id, stoneDiameter: size.stoneDiameter, holeDiameter: size.holeDiameter };
      stones.push(stone);
      const key = cellKey(cx, cy);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(stone);
    }
  }
  return stones;
}
