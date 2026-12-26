import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkClearances } from './clearance.mjs';

test('finds hole overlap even when the physical stones respect the gap', () => {
  const stones = [{x:0,y:0,stoneDiameter:4,holeDiameter:5},{x:4.4,y:0,stoneDiameter:4,holeDiameter:5}];
  const report = checkClearances(stones, {stoneGap:0.4,holeGap:0.4});
  assert.equal(report.stone.violations,0);
  assert.equal(report.hole.violations,1);
  assert(report.hole.examples[0].clearance < 0);
});

test('finds physical overlap even when cut holes have sufficient clearance', () => {
  const stones = [{x:0,y:0,stoneDiameter:5,holeDiameter:4},{x:4.4,y:0,stoneDiameter:5,holeDiameter:4}];
  const report = checkClearances(stones, {stoneGap:0.4,holeGap:0.4});
  assert.equal(report.stone.violations,1);
  assert.equal(report.hole.violations,0);
});

test('counts pairs once and limits examples without hiding the total', () => {
  const stones = Array.from({length:4}, () => ({x:0,y:0,stoneDiameter:2,holeDiameter:2}));
  const report = checkClearances(stones, {maxExamples:2});
  assert.equal(report.stone.violations,6);
  assert.equal(report.hole.examples.length,2);
  assert.equal(checkClearances([]).checkedStones,0);
  assert.throws(() => checkClearances(stones, {stoneGap:-1}));
});

test('spatial search matches independent all-pairs check for mixed sizes', () => {
  let seed = 42;
  const random = () => {seed = (Math.imul(seed,1664525)+1013904223) >>> 0; return seed / 4294967296;};
  const stones = Array.from({length:150}, () => ({
    x: random()*50-25, y: random()*50-25, stoneDiameter:1+random()*6, holeDiameter:1+random()*6,
  }));
  const expected = {stone:0, hole:0};
  for (let i=0; i<stones.length; i++) for (let j=0; j<i; j++) {
    const a=stones[i], b=stones[j], d=Math.hypot(a.x-b.x,a.y-b.y);
    if (d-(a.stoneDiameter+b.stoneDiameter)/2+1e-9 < 0.4) expected.stone++;
    if (d-(a.holeDiameter+b.holeDiameter)/2+1e-9 < 0.7) expected.hole++;
  }
  const report = checkClearances(stones,{stoneGap:0.4,holeGap:0.7});
  assert.equal(report.stone.violations,expected.stone);
  assert.equal(report.hole.violations,expected.hole);
});
