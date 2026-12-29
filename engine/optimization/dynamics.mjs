// Positive clearance on material, negative outside or inside a cutout.
// Even-odd parity is valid because input rings have already been validated.
export function boundary(rings) {
  const segments = []
  for (const ring of rings) ring.forEach(({x, y}, i) => {
    const b = ring[(i+1)%ring.length]
    const u = b.x-x, v = b.y-y
    segments.push({x,y,u,v,end:b.y,inv:1/(u*u+v*v)})
  })
  return (x,y,normal,cache) => {
    let inside = false, best = Infinity, dx = 0, dy = 0
    // A stone moving less than the anchor distance cannot cross a ring.
    // By the triangle inequality a segment more than twice that movement
    // behind the nearest cannot become nearest. Keep original tie order.
    let candidates = segments
    if (cache && (x-cache.x)**2+(y-cache.y)**2 < cache.range2) {
      candidates = cache.near
      inside = cache.inside
    }
    for (const s of candidates) {
      const a = x-s.x, b = y-s.y
      if (candidates===segments && (s.y>y)!==(s.end>y) && a < b*s.u/s.v) inside = !inside
      if (b*b>best && (s.end-y)**2>best && (s.y>y)===(s.end>y)) continue
      const t = Math.max(0,Math.min(1,(a*s.u+b*s.v)*s.inv))
      const ex = a-t*s.u, ey = b-t*s.v, d = ex*ex+ey*ey
      if (d<best) { best=d; dx=ex; dy=ey }
    }
    const distance = Math.sqrt(best)*(inside?1:-1)
    if (cache && candidates===segments) {
      const range = Math.min(0.5, Math.abs(distance)*0.9)
      cache.x=x
      cache.y=y
      cache.range2=range*range
      cache.inside=inside
      const limit = Math.abs(distance)+2*range+1e-7
      // Bounding boxes are a conservative lower bound on segment distance.
      cache.near=segments.filter(s=>
        Math.min(s.x,s.x+s.u)<=x+limit && Math.max(s.x,s.x+s.u)>=x-limit &&
        Math.min(s.y,s.end)<=y+limit && Math.max(s.y,s.end)>=y-limit)
    }
    if (normal) {
      normal.x = distance ? dx/distance : 0.6
      normal.y = distance ? dy/distance : 0.8
    }
    return distance
  }
}

// Sparse cells. Each pair enters the gradient once, before insertion.
export class Grid {
  constructor(cell) {
    this.cell = cell
    this.cells = new Map()
  }
  add(p) {
    const key = Math.floor(p.x/this.cell)*1000003+Math.floor(p.y/this.cell)
    const bucket = this.cells.get(key)
    if (bucket) bucket.push(p)
    else this.cells.set(key,[p])
  }
  near(x,y,span,visit) {
    const i = Math.floor(x/this.cell), j = Math.floor(y/this.cell)
    for (let a=i-span;a<=i+span;a++) for (let b=j-span;b<=j+span;b++) {
      const bucket = this.cells.get(a*1000003+b)
      if (bucket) for (const p of bucket) visit(p)
    }
  }
}

// Inertial descent of squared positive constraint violations. Trial state
// is private. A failed solve cannot move any previously accepted stone.
export function relax(points,c,iterations) {
  const cell = c.cell+c.spread, normal = {}
  const walls = points.map(()=>({x:0,y:0,range2:0}))
  // Reuse linked cell buckets across iterations. Leave a border for the
  // neighbour scan and use sparse storage for elongated or hollow shapes.
  const {minX,minY,width,height}=c.bounds
  const left=Math.floor(minX/cell), bottom=Math.floor(minY/cell)
  const cols=Math.ceil(width/cell)+4, rows=Math.ceil(height/cell)+4
  const sparse=cols*rows>Math.max(1024,points.length*16) ? new Grid(cell) : null
  const heads=new Int32Array(sparse?0:cols*rows)
  const tails=new Int32Array(heads.length)
  const next=new Int32Array(points.length)
  const offsets=[-rows-1,-rows,-rows+1,-1,0,1,rows-1,rows,rows+1]
  const velocity = new Float64Array(points.length*2)
  const force = new Float64Array(velocity.length)
  let dt = 0.22, alpha = 0.1, streak = 0
  let current, k, worst
  function pair(q) {
    const dx=current.x-q.x, dy=current.y-q.y
    const extra=current.r===c.largeRadius && q.r===c.largeRadius?c.spread:0
    const limit=current.r+q.r+c.gap+c.pad+extra
    const d2=dx*dx+dy*dy
    if (d2>=limit*limit) return
    const d=Math.sqrt(d2), overlap=limit-d
    worst=Math.max(worst,overlap)
    const fx=d?dx*overlap/d:overlap, fy=d?dy*overlap/d:0
    force[k]+=fx; force[k+1]+=fy
    force[q.index]-=fx; force[q.index+1]-=fy
  }
  for (let iter=0;iter<iterations;iter++) {
    if (!(iter%8) && c.stop()) return false
    if (sparse) sparse.cells.clear()
    else heads.fill(-1)
    force.fill(0)
    worst=0
    for (let i=0;i<points.length;i++) {
      current=points[i]
      k=current.index=2*i
      const depth=current.r+c.edgeGap+c.pad-c.wall(current.x,current.y,normal,walls[i])
      if (depth>0) {
        worst=Math.max(worst,depth)
        force[k]+=depth*normal.x
        force[k+1]+=depth*normal.y
      }
      if (sparse) {
        sparse.near(current.x,current.y,1,pair)
        sparse.add(current)
      } else {
        // Clamp trial outliers into edge cells. This never separates a
        // contacting pair. Append in point order for deterministic forces.
        const col=Math.max(1,Math.min(cols-2,Math.floor(current.x/cell)-left+2))
        const row=Math.max(1,Math.min(rows-2,Math.floor(current.y/cell)-bottom+2))
        const key=col*rows+row
        for (const offset of offsets) {
          for (let j=heads[key+offset];j!==-1;j=next[j]) pair(points[j])
        }
        if (heads[key]===-1) heads[key]=i
        else next[tails[key]]=i
        tails[key]=i
        next[i]=-1
      }
    }
    if (worst<c.pad*0.8) return true
    let power=0, speed=0, gradient=0
    for (let i=0;i<force.length;i++) {
      velocity[i]+=dt*force[i]
      power+=velocity[i]*force[i]
      speed+=velocity[i]**2
      gradient+=force[i]**2
    }
    if (power<=0) {
      velocity.fill(0)
      streak=0; alpha=0.1; dt*=0.5
      if (dt<1e-7) break
      continue
    }
    if (++streak>5) { dt=Math.min(0.62,dt*1.1); alpha*=0.99 }
    const mix=alpha*Math.sqrt(speed/gradient)
    for (let i=0;i<force.length;i++) velocity[i]=(1-alpha)*velocity[i]+mix*force[i]
    for (let i=0;i<points.length;i++) {
      const vx=velocity[2*i], vy=velocity[2*i+1]
      const step=Math.min(dt,0.5/Math.sqrt(vx*vx+vy*vy))
      points[i].x+=vx*step
      points[i].y+=vy*step
    }
  }
  return false
}
