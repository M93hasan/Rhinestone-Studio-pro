import type { PlacedStone, PlacementSettings, Point2D, ShapePreset, StoneSizeSpec } from '../types/studio';
import { blockedReason, manualStone, type Edit } from './manualPlacement';

export type BrushMode = 'scatter' | 'dense' | 'thin';
export interface BrushArgs {
  mode: BrushMode;
  path: Point2D[];
  radius: number;
  strength: number;
  stones: PlacedStone[];
  shape: ShapePreset;
  settings: PlacementSettings;
  size: StoneSizeSpec;
  serial: number;
}

const diameter = (s: StoneSizeSpec | PlacedStone) => Math.max(s.stoneDiameter, s.holeDiameter);

// A stroke covers a chain of capsules, including the gaps between pointer events.
// Reject runs of distant segments with one box test before checking distances.
function footprint(path: Point2D[], radius: number) {
  function build(lo: number, hi: number): (p: Point2D) => boolean {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (let i = lo; i <= hi; i++) {
      left = Math.min(left, path[i].x - radius);
      right = Math.max(right, path[i].x + radius);
      top = Math.min(top, path[i].y - radius);
      bottom = Math.max(bottom, path[i].y + radius);
    }
    const middle = (lo + hi) >> 1;
    const a = hi - lo > 8 ? build(lo, middle) : null;
    const b = a && build(middle, hi);
    return p => {
      if (p.x < left || p.x > right || p.y < top || p.y > bottom) return false;
      if (a && b) return a(p) || b(p);
      for (let i = lo; i < hi; i++) {
        const start = path[i], end = path[i + 1];
        const dx = end.x - start.x, dy = end.y - start.y;
        const x = p.x - start.x, y = p.y - start.y;
        const length2 = dx * dx + dy * dy;
        const t = length2 ? Math.max(0, Math.min(1, (x * dx + y * dy) / length2)) : 0;
        if ((x - t * dx) ** 2 + (y - t * dy) ** 2 <= radius ** 2) return true;
      }
      return false;
    };
  }
  return path.length === 1
    ? (p: Point2D) => Math.hypot(p.x - path[0].x, p.y - path[0].y) <= radius
    : build(0, path.length - 1);
}

// Sample by distance travelled so a single straight drag works like a succession of dabs.
function* dabs(path: Point2D[], step: number) {
  yield path[0];
  let remaining = step;
  for (let i = 1; i < path.length; i++) {
    const start = path[i - 1], dx = path[i].x - start.x, dy = path[i].y - start.y;
    const length = Math.hypot(dx, dy);
    while (remaining <= length && length > 0) {
      yield {x: start.x + dx * remaining / length, y: start.y + dy * remaining / length};
      remaining += step;
    }
    remaining -= length;
  }
  if (remaining < step / 2) yield path[path.length - 1];
}

/** One history transaction. Input stones are never mutated, even during scatter. */
export function brushStroke(args: BrushArgs): Edit[] {
  const {mode, path, stones, shape, size, settings, serial, radius, strength} = args;
  if (shape.isOpen || !path.length || !path.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))
    || !Number.isFinite(radius) || radius <= 0 || !Number.isFinite(strength) || strength <= 0) return [];
  const amount = Math.min(1, strength / 100);
  let seed = (settings.seed ^ Math.imul(serial, 0x9e3779b1)) >>> 0;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const inside = footprint(path, radius);
  const targets = mode === 'dense' ? [] : stones.filter(s =>
    !s.locked && !s.contour && !s.groupId && (settings.layoutMode !== 'contour' || s.manual) && inside(s));
  if (mode === 'thin') {
    const count = Math.min(targets.length, Math.max(1, Math.round(targets.length * amount)));
    for (let i = 0; i < count; i++) {
      const j = i + Math.floor(random() * (targets.length - i));
      [targets[i], targets[j]] = [targets[j], targets[i]];
    }
    return targets.slice(0, count).map(stone => ({kind:'erase', stone}));
  }

  if ((mode === 'dense' && stones.length >= 20000) || (mode === 'scatter' && !targets.length)) return [];

  // Use a mutable local index. The next stone must respect every accepted edit.
  const pitch = diameter(size) + settings.gap + 0.000002;
  const minimum = mode === 'dense' ? pitch / Math.sqrt(amount) : 0;
  const added = new Set<PlacedStone>();
  const cell = Math.max(minimum, stones.reduce((max, s) => Math.max(max, diameter(s)), diameter(size)) + settings.gap);
  const grid = new Map<string, Set<PlacedStone>>();
  function bucket(s: PlacedStone) {
    const key = Math.floor(s.x / cell) + ',' + Math.floor(s.y / cell);
    let set = grid.get(key);
    if (!set) grid.set(key, set = new Set());
    return set;
  }
  for (const s of stones) bucket(s).add(s);
  const vertices = [shape, ...(shape.extraComponents ?? [])].reduce((n, c) =>
    n + c.outer.length + c.holes.reduce((sum, h) => sum + h.length, 0), 0);
  // Bound both candidate work and expensive polygon checks on detailed CAD drawings.
  let probes = 30000, boundaryChecks = Math.max(1, Math.floor(3000000 / Math.max(1, vertices)));
  const edits: Edit[] = [];
  function accept(next: PlacedStone, old?: PlacedStone) {
    probes--;
    if (!inside(next)) return false;
    const x = Math.floor(next.x / cell), y = Math.floor(next.y / cell);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const nearby = grid.get((x + i) + ',' + (y + j));
      if (!nearby) continue;
      for (const s of nearby) {
        if (s === old) continue;
        const min = mode === 'dense' && added.has(s) ? minimum :
          Math.max(s.stoneDiameter + next.stoneDiameter, s.holeDiameter + next.holeDiameter) / 2 + settings.gap;
        if (Math.hypot(s.x - next.x, s.y - next.y) + 1e-9 < min) return false;
      }
    }
    boundaryChecks--;
    if (blockedReason(shape, settings, [], next)) return false;
    if (old) {
      bucket(old).delete(old);
      edits.push({kind:'erase', stone:old});
    }
    bucket(next).add(next);
    added.add(next);
    edits.push({kind:'add', stone:next});
    return true;
  }

  const id = () => 'brush:' + serial + ':' + edits.length;
  if (mode === 'scatter') {
    for (const s of targets) {
      const reach = Math.min(radius, diameter(s) + settings.gap) * amount;
      for (let i = 0; i < 12; i++) {
        if (probes <= 0 || boundaryChecks <= 0) return edits;
        const angle = random() * 2 * Math.PI, distance = reach * (0.6 + 0.4 * random()) * 0.5 ** Math.floor(i / 3);
        const x = +(s.x + Math.cos(angle) * distance).toFixed(6);
        const y = +(s.y + Math.sin(angle) * distance).toFixed(6);
        if ((x !== s.x || y !== s.y) && accept({...s, id:id(), x, y, manual:true}, s)) break;
      }
    }
  } else {
    const step = Math.max(pitch, radius * 0.7);
    const samples = Math.min(4096, Math.ceil(8 * (radius / pitch) ** 2));
    for (const p of dabs(path, step)) {
      // Aim at the pointer first, then try nearby free positions within each dab.
      for (let i = 0; i <= samples; i++) {
        if (probes <= 0 || boundaryChecks <= 0 || stones.length + edits.length >= 20000) return edits;
        const angle = random() * 2 * Math.PI, distance = i ? Math.sqrt(random()) * radius : 0;
        const next = manualStone({x:p.x + distance * Math.cos(angle), y:p.y + distance * Math.sin(angle)}, size, id());
        accept(next);
      }
    }
  }
  return edits;
}
