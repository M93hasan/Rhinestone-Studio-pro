import assert from 'node:assert/strict'
import {optimizePlacement} from './optimization/index.mjs'
const rect=(w,h,x=0,y=0)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]
const sizes=[{id:'ss6',stoneDiameter:2,holeDiameter:2.2},{id:'ss10',stoneDiameter:2.8,holeDiameter:3.2},{id:'ss16',stoneDiameter:4,holeDiameter:4.2}]
for (const [name,outer,holes=[]] of [
  ['kare-rozet',rect(50,50)], ['frame',rect(70,45),[rect(35,20,15,10)]],
  ['L',[...rect(60,12).slice(0,3),{x:14,y:12},{x:14,y:50},{x:0,y:50}]],
  ['strip',rect(80,6)], ['sheet',rect(150,120)]
]) for (const ratioMode of ['balanced','free-fill']) {
  const {metrics:m,valid,warnings}=await optimizePlacement({outer,holes,sizes,gap:.4,edgeGap:.8,gapBasis:'both',
    step:1.5,seed:1,ratios:{ss6:50,ss10:30,ss16:20},density:100},{ratioMode,maxVariants:1,timeBudgetMs:30000})
  assert.ok(valid && m.totalStones && m.minimumHoleGap>=.4 && m.minimumStoneGap>=.4)
  console.log(name,ratioMode,m.totalStones,...[m.stoneCoveragePercent,m.holeCoveragePercent,m.elapsedMs,
    ...Object.values(m.actualRatios)].map(x=>x.toFixed(2)),m.collisionCount,m.boundaryViolationCount,warnings.join(','))
}
