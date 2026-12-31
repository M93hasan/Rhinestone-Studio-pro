import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import dxf from 'dxf/lib/parseString.js'

test('production gauges preserve 24 centres, drill diameters and millimetre units',()=>{
  const read=ext=>readFileSync(new URL('../docs/rdworks/kalibrasyon.'+ext,import.meta.url),'utf8')
  const drawing=dxf.default(read('dxf'))
  assert.equal(drawing.header.insUnits,4)
  const svg=read('svg')
  assert.match(svg,/width="110mm" height="60mm" viewBox="0 0 110 60"/)
  const circles=[...svg.matchAll(/<circle cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/g)]
  assert.equal(circles.length,24)
  assert.equal(drawing.entities.length,24)
  const expected=[[5,5,5.2],[105,5,5.2],[5,55,5.2],[105,55,5.2]]
  for (const [y,n,pitch,diameter] of [[15,10,2.6,2.2],[25,6,3.6,3.2],[35,4,4.6,4.2]])
    for(let i=0;i<n;i++) expected.push([+(20+i*pitch).toFixed(6),y,diameter])
  for(const [i,[x,y,diameter]] of expected.entries()) {
    const e=drawing.entities[i]
    assert.deepEqual([e.type,e.x,60-e.y,e.r*2],['CIRCLE',x,y,diameter])
    assert.deepEqual(circles[i].slice(1).map(Number),[x,y,diameter/2])
  }
})
