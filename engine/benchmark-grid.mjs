// Run with node --expose-gc engine/benchmark-grid.mjs
import {placeGridStones} from './grid-placement.mjs'
import {checkClearances} from './clearance.mjs'
import assert from 'node:assert/strict'
for (const n of [1000,5000,10000,20000]) {
  const width=300,height=n/100*3
  const outer=[{x:0,y:0},{x:width,y:0},{x:width,y:height},{x:0,y:height}]
  const size={id:'test',stoneDiameter:2.4,holeDiameter:2.6}
  global.gc?.()
  const cpu=process.cpuUsage(), memory=process.memoryUsage().heapUsed, start=performance.now()
  const stones=placeGridStones({outer,size,gap:0.4,edgeGap:0.2,gapBasis:'both',pattern:'grid'})
  const elapsed=performance.now()-start, usage=process.cpuUsage(cpu)
  const heapDelta=process.memoryUsage().heapUsed-memory
  assert.equal(stones.length,n)
  const report=checkClearances(stones,{stoneGap:0.4,holeGap:0.4})
  assert.equal(report.stone.violations+report.hole.violations,0)
  console.log({n,ms:elapsed.toFixed(1),cpuMs:(usage.user+usage.system)/1000,heapDelta})
}
