import { diameterFor } from './geometry.mjs';
/** Places one fixed stone size along a polyline. All dimensions are in mm. */
export function placeAlongLine({ points, closed = false, size, gap, gapBasis, startOffset = 0, normalOffset = 0, refine = true }) {
  if (!Array.isArray(points) || points.length < 2 ||
      points.some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y))) throw new Error('Invalid line');
  if (!size || typeof size.id !== 'string' || !size.id ||
      !Number.isFinite(size.stoneDiameter) || size.stoneDiameter <= 0 ||
      !Number.isFinite(size.holeDiameter) || size.holeDiameter <= 0) throw new Error('Invalid size');
  if (!['stone','hole','both'].includes(gapBasis)) throw new Error('Choose stone, hole or both gap basis');
  if (!Number.isFinite(gap) || gap < 0 || !Number.isFinite(startOffset) || startOffset < 0 ||
      !Number.isFinite(normalOffset) || Math.abs(normalOffset) > 15 || typeof closed !== 'boolean' || typeof refine !== 'boolean') throw new Error('Invalid settings');

  const pts = points.map(p => ({x:p.x,y:p.y}));
  const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  if (closed && pts.length > 2 && dist(pts[0], pts[pts.length-1]) < 1e-10) pts.pop();
  if (closed && pts.length < 3) throw new Error('Closed line requires three points');
  const segments = [];
  let length = 0;
  const count = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < count; i++) {
    const a = pts[i], b = pts[(i+1) % pts.length], segmentLength = dist(a,b);
    if (segmentLength < 1e-10 || !Number.isFinite(segmentLength)) throw new Error('Invalid line segment');
    segments.push({a,b,start:length,length:segmentLength});
    length += segmentLength;
  }
  if (!Number.isFinite(length)) throw new Error('Invalid line length');
  const diameter = diameterFor(size,gapBasis);
  const minimum = diameter + gap;
  if (!Number.isFinite(minimum)) throw new Error('Invalid spacing');
  if (startOffset > length || (closed && startOffset >= length)) throw new Error('Start offset outside line');
  const candidates = closed ? Math.floor((length + 1e-12) / minimum) : Math.floor((length - startOffset + 1e-12) / minimum) + 1;
  if (candidates > 20000) throw new Error('Candidate limit exceeded');
  if (!candidates) return {stones:[], rejected:0, length};
  const spacing = closed ? length/candidates : minimum;
  const placed = [];
  const cells = new Map();
  const key = (x,y) => `${x},${y}`;
  let rejected = 0;
  function findSegment(position) {
    let low = 0, high = segments.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (position <= segments[mid].start + segments[mid].length + 1e-10) high = mid;
      else low = mid + 1;
    }
    return segments[low];
  }
  function attempt(position, order) {
    const segment = findSegment(position);
    const t = Math.max(0,Math.min(1,(position-segment.start)/segment.length));
    const point = {x:segment.a.x+(segment.b.x-segment.a.x)*t - normalOffset*(segment.b.y-segment.a.y)/segment.length,y:segment.a.y+(segment.b.y-segment.a.y)*t + normalOffset*(segment.b.x-segment.a.x)/segment.length};
    const cx=Math.floor(point.x/minimum), cy=Math.floor(point.y/minimum);
    let overlap=false;
    for(let dx=-1;dx<=1 && !overlap;dx++) for(let dy=-1;dy<=1 && !overlap;dy++)
      overlap=(cells.get(key(cx+dx,cy+dy)) ?? []).some(s => dist(s,point)+1e-9 < minimum);
    if (overlap) return false;
    placed.push({order,stone:{...point,id:size.id,stoneDiameter:size.stoneDiameter,holeDiameter:size.holeDiameter}});
    const cell=key(cx,cy);
    if (!cells.has(cell)) cells.set(cell,[]);
    cells.get(cell).push(point);
    return true;
  }
  for (let i=0; i<candidates; i++) {
    const position = closed ? (startOffset+i*spacing)%length : Math.min(length, startOffset+i*spacing);
    if (!attempt(position,i*spacing)) rejected++;
  }
  // Probe between initial candidates without moving existing stones, then
  // refine any remaining large arc-length gaps centered outward.
  if (refine) {
    const extent = closed ? length : length-startOffset;
    const increment = spacing/4;
    const probes = Math.floor((extent + 1e-12)/increment);
    for (let i=1; i<=probes; i++) {
      if (i%4 === 0) continue;
      const offset=i*increment;
      if (closed && offset >= length-1e-10) break;
      if (!closed && offset > extent + 1e-10) break;
      const position=closed ? (startOffset+offset)%length : Math.min(length, startOffset+offset);
      attempt(position,offset);
    }
    placed.sort((a,b)=>a.order-b.order);
    const intervals = [];
    for (let i=0; i+1<placed.length; i++) intervals.push([placed[i].order, placed[i+1].order]);
    if (closed && placed.length > 0) intervals.push([placed[placed.length-1].order, placed[0].order + length]);
    else if (!closed && placed.length > 0) {
      if (placed[0].order > minimum) intervals.push([0, placed[0].order]);
      if (extent - placed[placed.length-1].order > minimum) intervals.push([placed[placed.length-1].order, extent]);
    }
    const maxSubdivisions = 256;
    const minProbeStep = Math.min(0.025, minimum / 64);
    for (let idx = 0; idx < intervals.length; idx++) {
      const [lo, hi] = intervals[idx];
      const span = hi - lo;
      if (span <= minimum * 1.5) continue;
      const steps = Math.min(maxSubdivisions, Math.max(16, Math.ceil(span / minProbeStep)));
      const mid = Math.floor(steps / 2);
      for (let d = 0; d <= mid; d++) {
        const idxs = d === 0 ? [mid] : [mid - d, mid + d];
        let placedOffset = null;
        for (const k of idxs) {
          if (k <= 0 || k >= steps) continue;
          const rawOffset = lo + (span * k) / steps;
          const offset = closed ? rawOffset % length : rawOffset;
          const position = closed ? (startOffset + offset) % length : Math.min(length, startOffset + offset);
          if (attempt(position, offset)) { placedOffset = rawOffset; break; }
        }
        if (placedOffset !== null) {
          if (placedOffset - lo > minimum * 1.5) intervals.push([lo, placedOffset]);
          if (hi - placedOffset > minimum * 1.5) intervals.push([placedOffset, hi]);
          break;
        }
      }
    }
  }
  placed.sort((a,b)=>a.order-b.order);
  return {stones:placed.map(p=>p.stone),rejected,length};
}

