// Positive clearance on material, negative outside or inside a cutout.
// Even-odd parity is valid because input rings have already been validated.
export function boundary(rings) {
  const segments = []
  for (const ring of rings) ring.forEach(({x, y}, i) => {
    const b = ring[(i+1)%ring.length]
    const u = b.x-x, v = b.y-y
    segments.push({x,y,u,v,end:b.y,inv:1/(u*u+v*v)})
  })
  return (x,y,normal) => {
    let inside = false, best = Infinity, dx = 0, dy = 0
    for (const s of segments) {
      const a = x-s.x, b = y-s.y
      if ((s.y>y)!==(s.end>y) && a < b*s.u/s.v) inside = !inside
      if (b*b>best && (s.end-y)**2>best && (s.y>y)===(s.end>y)) continue
      const t = Math.max(0,Math.min(1,(a*s.u+b*s.v)*s.inv))
      const ex = a-t*s.u, ey = b-t*s.v, d = ex*ex+ey*ey
      if (d<best) { best=d; dx=ex; dy=ey }
    }
    const distance = Math.sqrt(best)*(inside?1:-1)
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
  const grid = new Grid(c.cell+c.spread), normal = {}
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
    grid.cells.clear()
    force.fill(0)
    worst=0
    for (let i=0;i<points.length;i++) {
      current=points[i]
      k=current.index=2*i
      const depth=current.r+c.edgeGap+c.pad-c.wall(current.x,current.y,normal)
      if (depth>0) {
        worst=Math.max(worst,depth)
        force[k]+=depth*normal.x
        force[k+1]+=depth*normal.y
      }
      grid.near(current.x,current.y,1,pair)
      grid.add(current)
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
