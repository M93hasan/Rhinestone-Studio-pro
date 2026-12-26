/** Places one fixed stone size along a polyline. All dimensions are in mm. */
export function placeAlongLine({ points, closed = false, size, gap, gapBasis, startOffset = 0, refine = true }) {
  if (!Array.isArray(points) || points.length < 2 ||
      points.some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y))) throw new Error('Invalid line');
  if (!size || typeof size.id !== 'string' || !size.id ||
      !Number.isFinite(size.stoneDiameter) || size.stoneDiameter <= 0 ||
      !Number.isFinite(size.holeDiameter) || size.holeDiameter <= 0) throw new Error('Invalid size');
  if (!['stone','hole'].includes(gapBasis)) throw new Error('Choose stone or hole gap basis');
  if (!Number.isFinite(gap) || gap < 0 || !Number.isFinite(startOffset) || startOffset < 0 ||
      typeof closed !== 'boolean' || typeof refine !== 'boolean') throw new Error('Invalid settings');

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
  const diameter = gapBasis === 'stone' ? size.stoneDiameter : size.holeDiameter;
  const minimum = diameter + gap;
  if (!Number.isFinite(minimum)) throw new Error('Invalid spacing');
  if (startOffset > length || (closed && startOffset >= length)) throw new Error('Start offset outside line');
  const candidates = closed ? Math.floor(length/minimum) : Math.floor((length-startOffset)/minimum)+1;
  if (candidates > 20000) throw new Error('Candidate limit exceeded');
  if (!candidates) return {stones:[], rejected:0, length};
  const spacing = closed ? length/candidates : minimum;
  const placed = [];
  const cells = new Map();
  const key = (x,y) => `${x},${y}`;
  let rejected = 0;
  function attempt(position, order) {
    const segment = segments.find(s => position <= s.start+s.length+1e-10) ?? segments[segments.length-1];
    const t = Math.max(0,Math.min(1,(position-segment.start)/segment.length));
    const point = {x:segment.a.x+(segment.b.x-segment.a.x)*t,y:segment.a.y+(segment.b.y-segment.a.y)*t};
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
    const position = closed ? (startOffset+i*spacing)%length : startOffset+i*spacing;
    if (!attempt(position,i*spacing)) rejected++;
  }
  // Probe between initial candidates without moving existing stones.
  if (refine) {
    const extent = closed ? length : length-startOffset;
    const increment = spacing/4;
    const probes = Math.floor(extent/increment);
    for (let i=1; i<=probes; i++) {
      const offset=i*increment;
      if (closed && offset >= length-1e-10) break;
      if (i%4 === 0) continue;
      const position=closed ? (startOffset+offset)%length : startOffset+offset;
      attempt(position,offset);
    }
  }
  placed.sort((a,b)=>a.order-b.order);
  return {stones:placed.map(p=>p.stone),rejected,length};
}
