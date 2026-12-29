import { optimizePlacement } from './index.mjs'
import { reference } from './reference.mjs'
import { placeStones } from '../placement.mjs'
import { signedArea } from '../geometry.mjs'
import assert from 'node:assert/strict'

const before=placeStones(reference)
const area=Math.abs(signedArea(reference.outer))
const coverage=before.reduce((sum,p)=>sum+Math.PI*(p.stoneDiameter/2)**2,0)*100/area
console.log('Original',before.length,coverage)
for (const optimizationLevel of ['quick','dense','maximum']) {
  const {metrics,warnings}=await optimizePlacement(reference,{optimizationLevel})
  console.log(optimizationLevel,metrics,warnings)
}

// Rectangles with a half-pitch margin on alternate rows.
for (const [cols,rows] of [[10,10],[25,20],[40,25],[100,50],[100,100],[200,125]]) {
  const pitch=3.40003
  const w=3.01+(cols-0.5)*pitch, h=3.01+(rows-1)*pitch*Math.sqrt(0.75)
  const outer=[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}]
  const result=await optimizePlacement({...reference,outer,sizes:[reference.sizes[0]]},
    {optimizationLevel:'quick',timeBudgetMs:5000})
  const m=result.metrics
  console.log(cols*rows,m.totalStones,m.elapsedMs,m.collisionCount,m.boundaryViolationCount)
  assert.ok(result.valid && m.totalStones>=cols*rows)
}
