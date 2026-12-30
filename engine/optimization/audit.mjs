import { inside, edgeDistance, diameterFor } from '../geometry.mjs'

// Independent sweep over the rounded export coordinates. Once both minima
// are finite, no pair beyond maxDiameter + max(minima, gap) can matter.
export function audit(points,c) {
  const stones=points.map(({x,y,size})=>({...size,x:+x.toFixed(6),y:+y.toFixed(6)}))
  const axis=c.bounds.width>=c.bounds.height?'x':'y'
  const ordered=stones.slice().sort((a,b)=>a[axis]-b[axis])
  let stone=Infinity, hole=Infinity, collisionCount=0, boundaryViolationCount=0
  let stoneArea=0, holeArea=0
  const counts=new Map(c.sizes.map(s=>[s.id,0]))
  // Also protect against a radius rounded upward by either exporter.
  const radius=p=>{
    const r=diameterFor(p,c.gapBasis)/2
    return c.gapBasis==='stone'?r:Math.max(r,+(p.holeDiameter/2).toFixed(6))
  }
  const radii=ordered.map(radius)
  const maxD=stones.reduce((d,p)=>Math.max(d,p.stoneDiameter,p.holeDiameter),0)+0.000001
  for (let i=0;i<ordered.length;i++) {
    const p=ordered[i]
    const r=radii[i]
    counts.set(p.id,counts.get(p.id)+1)
    stoneArea+=Math.PI*(p.stoneDiameter/2)**2
    holeArea+=Math.PI*(p.holeDiameter/2)**2
    if (!Number.isFinite(p.x+p.y) || !inside(p,c.outer) || c.holes.some(h=>inside(p,h)) ||
        c.rings.some(ring=>edgeDistance(p,ring)<r+c.edgeGap)) boundaryViolationCount++
    for (let j=i-1;j>=0;j--) {
      const q=ordered[j], dx=p.x-q.x
      if (p[axis]-q[axis]>maxD+Math.max(stone,hole,c.gap)) break
      const d=Math.hypot(dx,p.y-q.y)
      stone=Math.min(stone,d-(p.stoneDiameter+q.stoneDiameter)/2)
      hole=Math.min(hole,d-(p.holeDiameter+q.holeDiameter)/2)
      if (d<r+radii[j]+c.gap) collisionCount++
    }
  }
  const metrics={
    totalStones:stones.length, stoneCoveragePercent:stoneArea*100/c.area,
    emptySpacePercent:+Math.max(0,100-stoneArea*100/c.area).toFixed(2),
    holeCoveragePercent:holeArea*100/c.area, minimumStoneGap:stones.length<2?null:stone,
    minimumHoleGap:stones.length<2?null:hole, collisionCount,boundaryViolationCount,
    targetRatios:Object.fromEntries(c.sizes.map(s=>[s.id,c.weights.get(s.id)*100])),
    actualRatios:Object.fromEntries([...counts].map(([id,n])=>[id,n*100/(stones.length||1)]))
  }
  return {stones,metrics,valid:!collisionCount&&!boundaryViolationCount}
}
