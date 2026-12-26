import type { Point2D, ShapePreset } from '../types/studio';
type Stone = {x:number;y:number;stoneDiameter:number;holeDiameter:number};
function inside(p:Point2D, ring:Point2D[]):boolean {
  let result=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const a=ring[i], b=ring[j];
    if ((a.y>p.y)!==(b.y>p.y) && p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x) result=!result;
  }
  return result;
}
function edgeDistance(p:Point2D, ring:Point2D[]):number {
  let min=Infinity;
  for(let i=0;i<ring.length;i++) {
    const a=ring[i], b=ring[(i+1)%ring.length], dx=b.x-a.x, dy=b.y-a.y, len=dx*dx+dy*dy;
    const t=len ? Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/len)) : 0;
    min=Math.min(min,Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy));
  }
  return min;
}
/** Checks both circle sizes against every component's fill boundary, in mm. */
export function checkBoundaries(shape:ShapePreset, stones:Stone[], edgeGap:number) {
  const components=[{outer:shape.outer,holes:shape.holes},...(shape.extraComponents ?? [])];
  let stoneViolations=0, holeViolations=0;
  for(const s of stones) {
    const distances=components.filter(c=>inside(s,c.outer) && !c.holes.some(h=>inside(s,h)))
      .map(c=>Math.min(...[c.outer,...c.holes].map(r=>edgeDistance(s,r))));
    const maxDistance=distances.length ? Math.max(...distances) : -Infinity;
    if(maxDistance+1e-9 < s.stoneDiameter/2+edgeGap) stoneViolations++;
    if(maxDistance+1e-9 < s.holeDiameter/2+edgeGap) holeViolations++;
  }
  return {stoneViolations,holeViolations};
}
