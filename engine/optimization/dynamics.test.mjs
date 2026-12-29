import test from 'node:test'
import assert from 'node:assert/strict'
import { boundary, relax } from './dynamics.mjs'

const square=r=>[{x:-r,y:-r},{x:r,y:-r},{x:r,y:r},{x:-r,y:r}]

test('cached distances and normals match full scans across corners and cutouts',()=>{
  const wall=boundary([square(5),square(2)])
  const cache={}
  for (let i=-600;i<=600;i++) {
    const x=i/100, y=x+0.1*Math.sin(i/5)
    const normal={}, expected={}
    assert.equal(wall(x,y,normal,cache),wall(x,y,expected))
    assert.deepEqual(normal,expected)
  }
})

test('dense and sparse contact grids agree for negative coordinates and spread constraints',()=>{
  const config={cell:2.40003,spread:0.6,largeRadius:1,gap:0.4,pad:0.00003,
    edgeGap:0,wall:boundary([square(5)]),stop:()=>false}
  function run(width) {
    const points=[-4.3,-2,0,2].map(x=>({x,y:-3.1,r:1,separation:0.6}))
    const bounds={minX:-5,minY:-5,width,height:10}
    assert.ok(relax(points,{...config,bounds},350))
    for (const [i,p] of points.entries()) {
      for (const q of points.slice(0,i)) assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>=3)
    }
    return points
  }
  assert.deepEqual(run(10),run(100000))
})
