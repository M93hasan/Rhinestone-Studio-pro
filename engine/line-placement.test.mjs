import {test} from 'node:test';
import assert from 'node:assert/strict';
import {placeAlongLine} from './line-placement.mjs';
import {checkClearances} from './clearance.mjs';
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
test('refinement fills a gap without moving stones or breaking spacing',()=>{
  const points=[{x:15,y:7},{x:1,y:3},{x:7,y:2},{x:12,y:9}];
  const original=placeAlongLine({...basis,points,refine:false});
  const refined=placeAlongLine({...basis,points});
  assert.equal(original.stones.length,8);
  assert.equal(refined.stones.length,9);
  for(const old of original.stones) assert(refined.stones.some(s=>s.x===old.x && s.y===old.y));
  for(let i=0;i<refined.stones.length;i++) for(let j=0;j<i;j++)
    assert(Math.hypot(refined.stones[i].x-refined.stones[j].x,refined.stones[i].y-refined.stones[j].y)>=2.4-1e-9);
});
test('keeps exact endpoint stone despite floating-point segment sum drift',()=>{
  const points=Array.from({length:10},(_,i)=>({x:i*0.8,y:0}));
  const r=placeAlongLine({...basis,points,refine:false});
  assert.equal(r.stones.length,4);
  assert.ok(Math.abs(r.stones[3].x-7.2)<1e-9);
  assert.equal(checkClearances(r.stones,{stoneGap:0.4,holeGap:0.4}).stone.violations,0);
});
test('fills narrow curve gaps on closed contours while preserving 0.4 mm spacing',()=>{
  const heart=[];
  for(let i=0;i<48;i++){
    const t=(i/48)*Math.PI*2;
    const x=16*Math.sin(t)**3;
    const y=-(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t));
    heart.push({x:Number(((x+18)*2.1).toFixed(2)),y:Number(((y+16)*2.1).toFixed(2))});
  }
  const ss10={id:'ss10',stoneDiameter:2.8,holeDiameter:3.0};
  for(const gapBasis of ['stone','hole']){
    const original=placeAlongLine({points:heart,closed:true,size:ss10,gap:0.4,gapBasis,refine:false});
    const refined=placeAlongLine({points:heart,closed:true,size:ss10,gap:0.4,gapBasis,refine:true});
    assert.ok(refined.stones.length>=original.stones.length);
    if(gapBasis==='stone') assert.ok(refined.stones.length>original.stones.length);
    for(const old of original.stones) assert(refined.stones.some(s=>s.x===old.x && s.y===old.y));
    const report=checkClearances(refined.stones,{stoneGap:0.4,holeGap:0.4});
    assert.equal(report[gapBasis].violations,0);
  }
});
