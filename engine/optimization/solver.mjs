import {
  createRng, diameterFor, polygonBounds, signedArea, shuffleInPlace,
  validateAndNormalizePolygon, validateSizes, validateGapBasis
} from '../geometry.mjs'
import { boundary, Grid, relax } from './dynamics.mjs'
import { insert, tangencies } from './gaps.mjs'
import { audit } from './audit.mjs'

const levels = {quick:[1,500],balanced:[3,2000],dense:[8,5000],maximum:[20,15000],ultra:[50,60000]}
const tolerances = {strict:0,balanced:2,density:5,'free-fill':100}

function context(input,mode) {
  const {sizes,ratios,gap,edgeGap=0,gapBasis,step=0.5,density=100,seed=1}=input
  validateSizes(sizes)
  validateGapBasis(gapBasis)
  if (![gap,edgeGap,step,density,seed].every(Number.isFinite) ||
      gap<0 || edgeGap<0 || step<=0 || density<0 || density>100 ||
      new Set(sizes.map(s=>s.id)).size!==sizes.length) throw Error('Invalid placement input')
  if (ratios!==undefined && (!ratios || typeof ratios!=='object' || Array.isArray(ratios))) throw Error('Invalid ratios')
  const weights=new Map()
  let sum=0
  for (const s of sizes) {
    const w=ratios===undefined?1:Object.hasOwn(ratios,s.id)?ratios[s.id]:0
    if (!Number.isFinite(w) || w<0) throw Error('Invalid ratio')
    weights.set(s.id,w)
    sum+=w
  }
  if (!Number.isFinite(sum)) throw Error('Invalid weights')
  for (const [id,w] of weights) weights.set(id,w/(sum||1))
  const active=sizes.filter(s=>weights.get(s.id)>0).map(size=>({
    size,r:diameterFor(size,gapBasis)/2,w:weights.get(size.id)
  })).sort((a,b)=>b.r-a.r)
  const {outer,holes}=validateAndNormalizePolygon(input.outer,input.holes)
  const rings=[outer,...holes], bounds=polygonBounds(outer)
  if (rings.some(ring=>ring.some(p=>Math.max(Math.abs(p.x),Math.abs(p.y))>1e8)) ||
      active.some(s=>s.size.holeDiameter<0.000002 || s.size.holeDiameter>1e8)) {
    throw Error('Outside export range')
  }
  const area=Math.abs(signedArea(outer))-holes.reduce((a,h)=>a+Math.abs(signedArea(h)),0)
  const unit=active.reduce((a,s)=>a+s.w*(2*s.r+gap)**2,0)
  const pad=0.00003
  const cell=(active[0]?.r??1)*2+gap+pad
  // Only the largest active class gets an extra centre distance. Scale
  // it down when the requested share itself makes close pairs necessary.
  const largest=active.filter(s=>s.r===active[0].r)
  const share=largest.reduce((sum,s)=>sum+s.w,0)
  const largeSpread=input.spreadLarge && largest.length<active.length
    ? Math.max(0,Math.min(cell*0.60,Math.sqrt(unit/share)*0.85-cell)) : 0
  // Multi-class blue noise (Wei, RainbowNoise). All pairs obey the
  // physical exclusion distance. Give each class a second, quota-dependent
  // exclusion radius so rare sizes are dispersed even among smaller stones.
  const amount=input.dispersion ?? 0
  if (!Number.isFinite(amount) || amount<0 || amount>100) throw Error('Invalid dispersion')
  let spread=largeSpread
  for (const s of active) {
    const pitch=2*s.r+gap+pad
    const target=Math.sqrt(unit/s.w)*0.88
    const extra=active.length>1 ? Math.min(cell*0.85,Math.max(pitch*0.03,target-pitch))*amount/100 : 0
    s.separation=Math.max(extra,s.r===active[0].r?largeSpread:0)
    spread=Math.max(spread,s.separation)
  }
  const estimate=active.length?Math.max(1,Math.round(area/(unit*0.98))):0
  if (!Number.isFinite(area) || area<=0 || estimate>100000 ||
      Math.max(bounds.width,bounds.height)/cell>500000) throw Error('Unsupported geometry scale')
  return {amount,disperse:amount>0 && active.length>1,spread,largeRadius:active[0]?.r,outer,holes,rings,area,bounds,wall:boundary(rings),active,weights,sizes,mode,
    gap,edgeGap,gapBasis,step,density,seed,pad,cell,estimate}
}

function quota(c,n) {
  const counts=c.active.map(s=>Math.floor(n*s.w))
  const order=counts.map((v,i)=>({i,f:n*c.active[i].w-v})).sort((a,b)=>b.f-a.f)
  const left=n-counts.reduce((a,b)=>a+b,0)
  for (let i=0;i<left;i++) counts[order[i].i]++
  return counts
}

function matches(c,points) {
  if (!points.length || c.mode==='free-fill') return true
  const counts=new Map()
  for (const p of points) counts.set(p.size.id,(counts.get(p.size.id)||0)+1)
  const target=quota(c,points.length)
  return c.active.every((s,i)=>{
    const n=counts.get(s.size.id)||0
    return c.mode==='strict'?n===target[i]:Math.abs(n/points.length-s.w)*100<=tolerances[c.mode]+1e-10
  })
}

// Distorted triangular starts avoid large empty regions. Keep interior
// sites first, including sites close enough to require boundary projection.
function sites(c,n,rng) {
  const {width,height,minX,minY}=c.bounds
  const pitch=Math.sqrt(c.area/(0.866*n))*0.974
  const dy=pitch*Math.sqrt(0.75), result=[]
  const jitter=c.active.length===1 ? 0.12+0.007*c.amount : 0.12
  const phase=rng(), shift=rng()
  if ((width/pitch+2)*(height/dy+2)>500000) return []
  for (let row=0;row<=height/dy+1;row++) {
    if (!(row%32) && c.stop()) break
    for (let col=-1;col<=width/pitch;col++) {
      const x=minX+(col+shift+(row%2)*0.5+jitter*(rng()-0.5))*pitch
      const y=minY+(row+phase+jitter*(rng()-0.5))*dy
      const d=c.wall(x,y)
      if (d>=-pitch*0.45) result.push({x,y,d})
    }
  }
  return result.sort((a,b)=>b.d-a.d).slice(0,n)
}

function start(c,n,rng) {
  const coords=sites(c,n,rng)
  if (coords.length<n) return []
  const counts=quota(c,n)
  const types=c.active.flatMap((s,i)=>Array(counts[i]).fill(s))
  shuffleInPlace(types,rng)
  if (c.disperse) {
    // Assign the exact quota of each class, rarest first. Prefer sites
    // outside that class's exclusion disks, then fill remaining slots.
    const available=new Set(shuffleInPlace(coords.map((_,i)=>i),rng))
    const order=c.active.map((_,i)=>i).sort((a,b)=>counts[a]-counts[b])
    for (const j of order) {
      const type=c.active[j], pitch=2*type.r+c.gap+c.pad+type.separation
      const grid=new Grid(pitch)
      for (const pass of [0,1]) for (const i of available) {
        if (!counts[j]) break
        const p=coords[i]
        let free=true
        if (!pass && j!==order.at(-1)) grid.near(p.x,p.y,1,q=>{
          if ((p.x-q.x)**2+(p.y-q.y)**2<pitch*pitch) free=false
        })
        if (free) {
          types[i]=type
          available.delete(i)
          grid.add(p)
          counts[j]--
        }
      }
    }
  } else if (c.spread) {
    // Disperse the largest quota before relaxation without changing counts.
    const grid=new Grid(c.cell+c.spread)
    const order=shuffleInPlace(coords.map((_,i)=>i),rng)
    const pending=types.filter(t=>t.r===c.largeRadius)
    const rest=types.filter(t=>t.r!==c.largeRadius)
    for (const [j,i] of order.entries()) {
      const p=coords[i]
      let free=true
      grid.near(p.x,p.y,1,q=>{
        if (Math.hypot(p.x-q.x,p.y-q.y)<grid.cell) free=false
      })
      if (pending.length && (free || order.length-j===pending.length)) {
        types[i]=pending.pop()
        grid.add(p)
      } else types[i]=rest.pop()
    }
  }
  return coords.map(({x,y},i)=>({x,y,...types[i]}))
}

// Radius-aware rejection sampling. The next size is chosen by count
// deficit, so spatial rejection of larger stones cannot starve their quota.
function greedy(c,n,rng) {
  const grid=new Grid(c.cell+c.spread), points=[]
  const groups=c.active.map(()=>[])
  const {minX,minY,width,height}=c.bounds
  const single=c.active.length===1
  const pitch=2*c.active[0].r+c.gap+c.pad
  const dy=pitch*Math.sqrt(0.75)
  const border=c.active[0].r+c.edgeGap
  const inset=border+Math.max(0,Math.min(c.pad,(Math.min(width,height)-2*border)/2))
  function tryPoint(x,y,i) {
    const s=c.active[i]
    if (c.wall(x,y)<s.r+c.edgeGap) return
    let ok=true
    grid.near(x,y,1,q=>{
      const extra=s.size.id===q.size.id?s.separation:0
      if (Math.hypot(x-q.x,y-q.y)<s.r+q.r+c.gap+c.pad/2+extra) ok=false
    })
    if (ok) {
      const p={x,y,...s}
      grid.add(p); points.push(p); groups[i].push(p)
    }
  }
  if (single && !c.amount) {
    for (let row=0;row*dy+2*inset<=height && !c.stop();row++) {
      for (let col=0;(col+row%2/2)*pitch+2*inset<=width;col++) {
        tryPoint(minX+inset+(col+row%2/2)*pitch,minY+inset+row*dy,0)
      }
    }
    if (points.length) return c.density===100 && !c.targetCount?points:shuffleInPlace(points,rng).slice(0,n)
  }
  for (let k=0;k<Math.min(n*20+50,500000) && points.length<n;k++) {
    if (!(k%256) && c.stop()) break
    let best=0, deficit=-Infinity
    for (let i=0;i<c.active.length;i++) {
      const d=c.active[i].w*(points.length+1)-groups[i].length
      if (d>deficit) { best=i; deficit=d }
    }
    tryPoint(minX+rng()*width,minY+rng()*height,best)
  }
  for (let count=points.length;count>0;count--) {
    const counts=quota(c,count)
    if (counts.every((v,i)=>v<=groups[i].length)) return groups.flatMap((g,i)=>g.slice(0,counts[i]))
  }
  return []
}

function grow(c,best,accept,variant) {
  const points=best.stones.map(p=>({x:p.x,y:p.y,...c.active.find(s=>s.size.id===p.id)}))
  const candidates=c.active.filter(s=>matches(c,[...points,s]))
  const ratios=best.metrics.actualRatios
  if (c.mode==='free-fill') candidates.reverse()
  else candidates.sort((a,b)=>(b.w-a.w)*100+ratios[a.size.id]-ratios[b.size.id])
  return insert(points,c,candidates,accept,variant)
}

function* fillSites(c,points,grid,rng) {
  const count=points.length
  if (rng) {
    const {width,height,minX,minY}=c.bounds
    for (let k=0;k<count*8;k++) {
      // Sample the exclusion ring of large stones as well as the entire sheet.
      let x=minX+rng()*width,y=minY+rng()*height
      if (c.mode==='free-fill' && c.active.length>1 && k%2===0) {
        const anchor=points[(k/2)%count]
        const radius=anchor.r+c.active.at(-1).r+c.gap+2*c.pad
        const angle=rng()*2*Math.PI
        x=anchor.x+radius*Math.cos(angle)
        y=anchor.y+radius*Math.sin(angle)
      }
      yield [x,y]
    }
    return
  }
  // Probe both normals. The signed distance test rejects the exterior,
  // hole interiors and the wrong side of concave corners.
  const r=c.active.at(-1).r, inset=r+c.edgeGap+2*c.pad
  for (const ring of c.rings) for (let i=0;i<ring.length;i++) {
    const a=ring[i], b=ring[(i+1)%ring.length]
    const length=Math.hypot(b.x-a.x,b.y-a.y)
    if (!length) continue
    const dx=(b.x-a.x)/length, dy=(b.y-a.y)/length
    const span=Math.max(0,length-2*inset), steps=Math.max(1,Math.ceil(span/r*3))
    for (let j=0;j<=steps;j++) {
      const t=(length-span)/2+span*j/steps
      for (const d of [-inset,inset]) yield [a.x+t*dx-d*dy,a.y+t*dy+d*dx]
    }
  }
  // Freeze the anchor set, but test each site against all accepted additions.
  const anchors=new Set(points.slice(0,count))
  for (let i=0;i<count;i++) {
    if (!(i%64) && c.stop()) return
    const a=points[i], sites=[]
    anchors.delete(a)
    grid.near(a.x,a.y,2,b=>{
      if (anchors.has(b)) tangencies(a,b,r+c.gap+2*c.pad,(x,y)=>sites.push([x,y]))
    })
    yield* sites
  }
}

// Large layouts amortize validation over a batch of local insertions.
function bulkFill(c,best,accept,rng) {
  const grid=new Grid(c.cell+c.spread), counts=new Map()
  const points=best.stones.map(p=>{
    const q={x:p.x,y:p.y,...c.active.find(s=>s.size.id===p.id)}
    grid.add(q)
    counts.set(p.id,(counts.get(p.id)||0)+1)
    return q
  })
  const candidates=c.active.slice().reverse()
  let k=0
  for (const [x,y] of fillSites(c,points,grid,rng)) {
    if (!(k++%128) && c.stop()) break
    if (points.length>=(c.targetCount??20000)) break
    const blocked=new Set()
    let available=c.wall(x,y)-c.edgeGap-c.pad
    if (available<c.active.at(-1).r) continue
    grid.near(x,y,1,p=>{
      const distance=Math.hypot(x-p.x,y-p.y)
      available=Math.min(available,distance-p.r-c.gap-c.pad)
      if (distance<2*p.r+c.gap+c.pad+p.separation) blocked.add(p.size.id)
    })
    if (available<c.active.at(-1).r) continue
    const n=points.length+1
    const target=quota(c,n)
    for (const s of candidates) {
      if (s.r>available || blocked.has(s.size.id)) continue
      if (c.mode!=='free-fill' && !c.active.every((type,i)=>{
        const count=(counts.get(type.size.id)||0)+Number(type===s)
        return c.mode==='strict'?count===target[i]:Math.abs(count/n-type.w)*100<=tolerances[c.mode]
      })) continue
      const p={x,y,...s}
      points.push(p)
      grid.add(p)
      counts.set(s.size.id,(counts.get(s.size.id)||0)+1)
      break
    }
  }
  if (points.length>best.stones.length) accept(points)
}

export async function solve(input,options) {
  const begin=performance.now(), elapsed=()=>performance.now()-begin
  const {optimizationLevel='dense',ratioMode='balanced',onProgress,shouldCancel}=options
  if (!Object.hasOwn(levels,optimizationLevel) || !Object.hasOwn(tolerances,ratioMode)) throw Error('Invalid mode')
  const [variants,budget]=levels[optimizationLevel]
  const {timeBudgetMs=budget,maxVariants=variants}=options
  if (!Number.isFinite(timeBudgetMs) || timeBudgetMs<0 || !Number.isSafeInteger(maxVariants) || maxVariants<1) throw Error('Invalid budget')
  const c=context(input,ratioMode)
  let cancelled=false, completed=0, initial=0, stale=0
  c.stop=()=> (cancelled ||= !!shouldCancel?.()) || elapsed()>=timeBudgetMs
  c.gapCache=new Map()
  let best=audit([],c)
  c.targetCount=input.targetCount
  if (c.targetCount!==undefined && (!Number.isSafeInteger(c.targetCount) || c.targetCount<1 || c.targetCount>20000))
    throw Error('Invalid count')
  const cap=c.targetCount ?? Math.ceil(c.estimate*c.density/100)
  const preview=onProgress && c.active.every(({size})=>
    typeof size.ssCode==='string' && typeof size.colorHex==='string')
  function accept(points) {
    if (points.length>c.targetCount || points.length<best.stones.length || !matches(c,points)) return false
    const next=audit(points,c)
    if (!next.valid || (points.length===best.stones.length &&
        next.metrics.stoneCoveragePercent<=best.metrics.stoneCoveragePercent)) return false
    best=next
    c.gapCache.clear()
    if (preview && initialised) report(current,100*(current-1)/maxVariants,true)
    return true
  }
  function report(v,progressPercent,snapshot=false) {
    // Never let a progress callback modify the accepted coordinates.
    const bestStones=snapshot?best.stones.map(p=>({...p,sizeId:p.id})):undefined
    onProgress?.({...(snapshot?{bestStones}:{}),progressPercent,currentVariant:v,totalVariants:maxVariants,
      initialStoneCount:initial,bestStoneCount:best.stones.length,
      bestCoveragePercent:best.metrics.stoneCoveragePercent,elapsedMs:elapsed()})
  }
  let current=0, initialised=false
  for (let variant=1;cap && variant<=maxVariants && !c.stop();variant++) {
    current=variant
    const rng=createRng(c.seed+7919*(variant-1))
    const previous=best
    report(variant,100*(variant-1)/maxVariants)
    if (variant===1) {
      accept(greedy(c,cap,createRng(c.seed)))
      initial=best.stones.length
      initialised=true
      if (preview && initial) report(current,0,true)
    }
    // A full staggered grid already meets the bulk target on regular stock.
    if ((c.targetCount || c.active.length===1) && best.stones.length>=cap) {
      completed++
      break
    }
    let n=c.targetCount || c.density<100?cap:Math.max(best.stones.length+1,Math.round(cap*(1-(variant%3)*0.012)))
    for (let attempt=0;n>best.stones.length && !c.stop() && attempt<(best.stones.length>=cap*0.94?2:12);attempt++) {
      const trial=start(c,n,rng)
      if (trial.length && relax(trial,c,700) && accept(trial)) break
      n-=Math.max(1,Math.ceil((n-best.stones.length)*0.08))
    }
    if (c.targetCount && best.stones.length===cap) { completed++; break }
    if (c.density===100 && best.stones.length>=1000 && !c.stop()) {
      bulkFill(c,best,accept,rng)
    } else if (c.density===100 && !c.stop()) {
      for (let i=0;i<(variant===1 && c.active.length>1 ? 12 : 4) && !c.stop();i++) {
        if (!grow(c,best,accept,variant)) break
      }
    }
    if (c.stop()) break
    completed++
    stale=previous===best?stale+1:0
    if (stale>=5 || (c.density<100 && best.stones.length===cap)) break
    if (variant<maxVariants) await new Promise(resolve=>setTimeout(resolve,0))
  }
  if (c.density===100 && !c.targetCount && c.active.length>1 && best.stones.length && !c.stop())
    bulkFill(c,best,accept)
  const warnings=[]
  if (c.targetCount && best.stones.length<c.targetCount) warnings.push('count-target-unmet')
  if (cancelled) warnings.push('cancelled')
  else if (elapsed()>=timeBudgetMs) warnings.push('time-budget')
  if (!c.active.length) warnings.push('no-active-sizes')
  else if (c.density && !best.stones.length) warnings.push('no-feasible-placement')
  const freeDrift=ratioMode==='free-fill' && c.active.some(s=>
    Math.abs(best.metrics.actualRatios[s.size.id]-s.w*100)>5+1e-10)
  if (cap && (!best.stones.length || freeDrift)) warnings.push('ratio-target-unmet')
  report(current,100)
  Object.assign(best.metrics,{initialStoneCount:initial,addedStones:best.stones.length-initial,
    elapsedMs:elapsed(),completedVariants:completed})
  return {...best,warnings}
}
