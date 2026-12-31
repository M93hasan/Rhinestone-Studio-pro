import { writeFileSync } from 'node:fs'
import { exportCutDxf } from './dxf-export.mjs'
import { exportCutSvg } from './svg-export.mjs'

// 100 × 50 mm centre-to-centre references, plus 10/6/4 gauge holes.
const stones=[]
for (const y of [5,55]) for (const x of [5,105])
  stones.push({x,y,stoneDiameter:4.8,holeDiameter:5.2})
for (const [y,n,stoneDiameter,holeDiameter] of [[15,10,2,2.2],[25,6,2.8,3.2],[35,4,4,4.2]])
  for (let i=0;i<n;i++) stones.push({x:20+i*(holeDiameter+.4),y,stoneDiameter,holeDiameter})

const target=ext=>new URL('../docs/rdworks/kalibrasyon.'+ext,import.meta.url)
writeFileSync(target('dxf'),exportCutDxf(stones,{heightMm:60}))
writeFileSync(target('svg'),exportCutSvg(stones,{margin:2.4}))
