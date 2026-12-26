import {test} from 'node:test';
import assert from 'node:assert/strict';
import {placeAlongLine} from './line-placement.mjs';
const size={id:'s',stoneDiameter:2,holeDiameter:2.2};
const basis={size,gap:0.4,gapBasis:'stone'};
test('open line respects start offset, size and spacing',()=>{
  const r=placeAlongLine({...basis,points:[{x:0,y:0},{x:10,y:0}],startOffset:1});
  assert.deepEqual(r.stones.map(s=>Number(s.x.toFixed(2))),[1,3.4,5.8,8.2]);
  assert(r.stones.every(s=>s.stoneDiameter===2 && s.holeDiameter===2.2));
});
test('sharp turns and self-crossings cannot produce colliding stones',()=>{
  const r=placeAlongLine({...basis,points:[{x:0,y:0},{x:10,y:0},{x:0,y:1},{x:10,y:1}]});
  assert(r.rejected>0);
  for(let i=0;i<r.stones.length;i++) for(let j=0;j<i;j++)
    assert(Math.hypot(r.stones[i].x-r.stones[j].x,r.stones[i].y-r.stones[j].y)>=2.4-1e-9);
});
test('closed ring avoids duplicate endpoint and checks seam',()=>{
  const r=placeAlongLine({...basis,closed:true,points:[{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10},{x:0,y:0}]});
  assert(r.stones.length>0);
  for(let i=0;i<r.stones.length;i++) for(let j=0;j<i;j++)
    assert(Math.hypot(r.stones[i].x-r.stones[j].x,r.stones[i].y-r.stones[j].y)>=2.4-1e-9);
});
test('rejects invalid segments and excessive requests',()=>{
  assert.throws(()=>placeAlongLine({...basis,points:[{x:0,y:0},{x:0,y:0}]}));
  assert.throws(()=>placeAlongLine({...basis,points:[{x:0,y:0},{x:100000,y:0}]}));
  assert.throws(()=>placeAlongLine({...basis,points:[{x:0,y:0},{x:5,y:0}],startOffset:6}));
});
