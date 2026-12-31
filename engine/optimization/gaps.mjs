import { Grid, relax } from './dynamics.mjs'

// Intersections of two exclusion circles, for both possible tangent sites.
export function tangencies(a,b,r,visit) {
  const dx=b.x-a.x, dy=b.y-a.y, d=Math.hypot(dx,dy)
  const u=a.r+r, v=b.r+r
  if (!d || d>u+v || d<Math.abs(u-v)) return
  const t=(u*u-v*v+d*d)/(2*d*d)
  const h=Math.sqrt(Math.max(0,u*u/(d*d)-t*t))
  for (const sign of [-1,1]) visit(a.x+t*dx+sign*h*dy,a.y+t*dy-sign*h*dx)
}

// Maximise the lower envelope of wall and neighbour clearances. Unlike
// unweighted triangle circumcentres this respects all three contact radii.
function voids(points,c,r) {
  const grid=new Grid(c.cell)
  for (const p of points) grid.add(p)
  const bins=new Map()
  const {width,height,minX,minY}=c.bounds
  function score(x,y) {
    let d=Math.min(c.cell,c.wall(x,y)-c.edgeGap)
    if (d<=0) return d
    grid.near(x,y,2,p=>{
      const dx=x-p.x, dy=y-p.y
      if (dx*dx+dy*dy<=(d+p.r+c.gap+1e-9)**2) {
        d=Math.min(d,Math.hypot(dx,dy)-p.r-c.gap)
      }
    })
    return d
  }
  function visit(x,y) {
    const d=score(x,y)
    if (d<=0) return
    const key=Math.floor((x-minX)/c.cell)*1000003+Math.floor((y-minY)/c.cell)
    if (!bins.has(key) || d>bins.get(key).d) bins.set(key,{x,y,d})
  }
  const step=Math.max(c.step,r*0.65,Math.sqrt(width*height/12000),Math.max(width,height)/12000)
  visit(minX+width/2,minY+height/2)
  for (let i=0;i<=width/step;i++) {
    if (!(i%8) && c.stop()) return []
    for (let j=0;j<=height/step;j++) visit(minX+i*step,minY+j*step)
  }
  for (const p of points) {
    if (c.stop()) return []
    grid.near(p.x,p.y,2,q=>{
      if (q.x>p.x || (q.x===p.x && q.y>p.y)) tangencies(p,q,r+c.gap+c.pad,visit)
    })
  }
  const top=[...bins.values()].sort((a,b)=>b.d-a.d).slice(0,12)
  for (const p of top) {
    for (let h=step/2;h>0.004;h/=2) {
      const {x,y}=p
      for (let i=0;i<8;i++) {
        const u=x+h*Math.cos(i*Math.PI/4), v=y+h*Math.sin(i*Math.PI/4)
        const d=score(u,v)
        if (d>p.d) Object.assign(p,{x:u,y:v,d})
      }
    }
  }
  return top.sort((a,b)=>b.d-a.d)
}

// Rebuild the closest cluster around a void, optionally permuting its
// sizes. Contacts propagate into the surrounding packing during descent.
export function insert(points,c,types,accept,variant) {
  for (const type of types) {
    // Repeated variants on the same accepted layout share identical voids.
    let gaps=c.gapCache.get(type)
    if (!gaps) {
      gaps=voids(points,c,type.r).slice(0,3).map(site=>({...site,failed:new Set()}))
      c.gapCache.set(type,gaps)
    }
    for (const site of gaps) {
      if (c.stop()) return false
      const shift=variant%2===0 && site.d<type.r ? (variant/2)%(Math.min(points.length,5)+1) : 0
      if (site.failed.has(shift)) continue
      const distance=p=>(p.x-site.x)**2+(p.y-site.y)**2
      const trial=points.map(p=>({...p})).sort((a,b)=>distance(a)-distance(b))
      const cluster=trial.splice(0,5)
      cluster.push({x:site.x,y:site.y,...type})
      if (shift) {
        const coords=cluster.map(({x,y})=>({x,y}))
        cluster.forEach((p,i)=>Object.assign(p,coords[(i+shift)%coords.length]))
      }
      trial.push(...cluster)
      if (relax(trial,c,350) && accept(trial)) return true
      site.failed.add(shift)
    }
  }
  return false
}
