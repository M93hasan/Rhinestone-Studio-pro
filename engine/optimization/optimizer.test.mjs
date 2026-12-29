import test from 'node:test'
import assert from 'node:assert/strict'
import { optimizePlacement } from './index.mjs'
import { reference } from './reference.mjs'
import { placeStones } from '../placement.mjs'
import { inside, edgeDistance, diameterFor } from '../geometry.mjs'
import { exportCutSvg } from '../svg-export.mjs'

const rectangle=(w,h)=>[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}]
const radial=(n,f)=>Array.from({length:n},(_,i)=>{
  const t=2*Math.PI*i/n
  return {x:f(i,t)*Math.cos(t),y:f(i,t)*Math.sin(t)}
})
const circle=r=>radial(48,()=>r)
const quick={maxVariants:1,timeBudgetMs:10000}
const small={id:'SS6',stoneDiameter:2,holeDiameter:2.2}
const custom={id:'custom',stoneDiameter:3.13,holeDiameter:3.47}
const [a,b,d]=reference.sizes

function verify(c,result) {
  const {stones,metrics}=result
  assert.ok(result.valid && stones.length>0)
  assert.equal(metrics.collisionCount+metrics.boundaryViolationCount,0)
  assert.equal(metrics.totalStones,stones.length)
  const radius=p=>diameterFor(p,c.gapBasis)/2
  let minimum=Infinity
  for (const [i,p] of stones.entries()) {
    const size=c.sizes.find(s=>s.id===p.id)
    assert.ok(size && (!c.ratios || c.ratios[p.id]>0))
    assert.equal(size.stoneDiameter,p.stoneDiameter)
    assert.equal(size.holeDiameter,p.holeDiameter)
    assert.ok(inside(p,c.outer))
    for (const hole of c.holes??[]) assert.ok(!inside(p,hole))
    for (const ring of [c.outer,...c.holes??[]]) assert.ok(edgeDistance(p,ring)>=radius(p)+c.edgeGap)
    for (const q of stones.slice(0,i)) {
      const dist=Math.hypot(p.x-q.x,p.y-q.y)
      assert.ok(dist>=radius(p)+radius(q)+c.gap)
      minimum=Math.min(minimum,dist-(p.holeDiameter+q.holeDiameter)/2)
    }
  }
  assert.equal(metrics.minimumHoleGap,stones.length>1?minimum:null)
}

test('preset baseline, monotone best and six-place SVG output',async()=>{
  assert.equal(placeStones(reference).length,89)
  const events=[]
  const result=await optimizePlacement(reference,{maxVariants:3,timeBudgetMs:30000,onProgress:p=>events.push(p)})
  verify(reference,result)
  assert.ok(result.stones.length>=140 && result.metrics.stoneCoveragePercent>=59.9)
  assert.ok(events.every((p,i)=>!i || p.bestStoneCount>=events[i-1].bestStoneCount))
  assert.equal(events.at(-1).progressPercent,100)
  const exported=[...exportCutSvg(result.stones).matchAll(/cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/g)]
  assert.deepEqual(exported.map(m=>m.slice(1).map(Number)),result.stones.map(p=>[p.x,p.y,p.holeDiameter/2]))
})

const shapes=[
  ['star',radial(10,i=>i%2?10:21),[],[small,a]],
  ['circle',circle(15),[],[a,b]],
  ['square',rectangle(29,29),[],[a,b,d]],
  ['triangle',[{x:0,y:0},{x:17,y:33},{x:36,y:0}],[],[small,a,b,d]],
  ['letter A',[[38,4],[46,4],[80,88],[64,88],[56,66],[28,66],[20,88],[4,88]].map(([x,y])=>({x,y})),
    [[{x:42,y:24},{x:33,y:51},{x:51,y:51}]],[b]],
  ['annulus',circle(16),[circle(7)],[custom,a]],
  ['complex SVG polygon',radial(128,(_,t)=>16+3*Math.cos(7*t)+Math.sin(13*t)),[circle(4)],[a,b]],
  ['thin strip',rectangle(112,3.4),[],[a]]
]
for (const [i,[name,outer,holes,sizes]] of shapes.entries()) test(name,async()=>{
  const c={...reference,outer,holes,sizes,ratios:undefined,edgeGap:0.1,
    gap:[0,0.2,0.3,0.4,0.5,1][i%6],gapBasis:i%2?'stone':'hole'}
  verify(c,await optimizePlacement(c,{...quick,ratioMode:'strict'}))
})

for (const weights of [[43,43,14],[50,30,20],[20,30,50],[10,80,10],[0,50,50],[100,0,0]]) {
  test('ratios '+weights,async()=>{
    const ratios={SS10:weights[0],SS16:weights[1],SS20:weights[2]}
    const c={...reference,outer:rectangle(36,36),ratios}
    for (const [ratioMode,limit] of [['strict',0],['balanced',2],['density',5],['free-fill',100]]) {
      const result=await optimizePlacement(c,{...quick,ratioMode})
      verify(c,result)
      const n=result.stones.length
      for (const [id,v] of Object.entries(result.metrics.actualRatios)) {
        assert.ok(Math.abs(v-ratios[id])<=(limit||100/n)+1e-9)
      }
    }
  })
}
test('cancellation, empty selections, impossibility, validation and repeatability',async()=>{
  const run=(input,options)=>optimizePlacement({...reference,...input},{...quick,...options})
  assert.ok((await run({},{shouldCancel:()=>true})).warnings.includes('cancelled'))
  assert.ok((await run({},{timeBudgetMs:0})).warnings.includes('time-budget'))
  assert.equal((await run({density:0})).stones.length,0)
  assert.equal((await run({ratios:{SS10:0}})).stones.length,0)
  assert.ok((await run({outer:rectangle(1,1)})).warnings.includes('ratio-target-unmet'))
  await assert.rejects(run({gap:-1}))
  await assert.rejects(run({ratios:{SS10:-2}}))
  await assert.rejects(run({sizes:[a,a]}))
  const input={density:50}
  assert.deepEqual((await run(input)).stones,(await run(input)).stones)
})

test('mixed batch with over 1000 centres respects zero weights and gap',async()=>{
  const c={...reference,outer:rectangle(190,190),ratios:{SS10:60,SS16:40,SS20:0}}
  const result=await optimizePlacement(c,{...quick,timeBudgetMs:600,ratioMode:'free-fill'})
  assert.ok(result.stones.length>=1000)
  verify(c,result)
})

test('PR 28 preview receives detached best stones and empty area',async()=>{
  const sizes=[{...a,ssCode:'SS10',colorHex:'#ffffff'}]
  const snapshots=[]
  const result=await optimizePlacement({...reference,sizes,outer:rectangle(25,25)},{
    ...quick,onProgress(p) {
      if (!p.bestStones) return
      snapshots.push(p.bestStoneCount)
      assert.equal(p.bestStones.length,p.bestStoneCount)
      assert.equal(p.bestStones[0].sizeId,a.id)
      p.bestStones[0].x=-1
    }
  })
  assert.equal(snapshots.at(-1),result.stones.length)
  assert.ok(result.stones.every(p=>p.x>=0))
  assert.equal(result.metrics.emptySpacePercent,+(100-result.metrics.stoneCoveragePercent).toFixed(2))
})

test('spread the largest selected size while keeping the mixed quota and diameters',async()=>{
  const input={...reference,spreadLarge:true,gapBasis:'stone'}
  const result=await optimizePlacement(input,{maxVariants:2,timeBudgetMs:20000})
  verify(input,result)
  const large=result.stones.filter(p=>p.id==='SS20')
  assert.ok(large.length>=18)
  for(const [i,p] of large.entries()) for(const q of large.slice(i+1)) {
    assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>8)
  }
})

test('multi-class separation covers all sizes and preserves physical diameters',async()=>{
  const input={...reference,gapBasis:'stone',dispersion:60}
  const result=await optimizePlacement(input,quick)
  verify(input,result)
  assert.ok(result.stones.length>100)
  for(const s of input.sizes) {
    const group=result.stones.filter(p=>p.id===s.id)
    assert.ok(group.length>10)
    for(const [i,p] of group.entries()) for(const q of group.slice(i+1))
      assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>s.stoneDiameter+input.gap+0.06)
  }
})

test('single-size scatter breaks up regular rows without changing the diameter',async()=>{
  const input={...reference,outer:rectangle(22,20),sizes:[a],dispersion:60}
  const result=await optimizePlacement(input,quick)
  verify(input,result)
  assert.ok(new Set(result.stones.map(s=>s.y)).size>8)
})
