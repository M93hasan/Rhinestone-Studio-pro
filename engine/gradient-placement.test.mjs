import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeDensityGradient, placeSizeGradient } from './gradient-placement.mjs';
import { checkClearances } from './clearance.mjs';

const rectangle = (x1, y1, x2, y2) => [
  { x: x1, y: y1 },
  { x: x2, y: y1 },
  { x: x2, y: y2 },
  { x: x1, y: y2 },
];

const sizes = [
  { id: 'ss20', stoneDiameter: 4.8, holeDiameter: 5.0 },
  { id: 'ss10', stoneDiameter: 2.8, holeDiameter: 3.0 },
  { id: 'ss6', stoneDiameter: 2.0, holeDiameter: 2.2 },
];

test('density gradient places more stones on dense start side across all 4 directions for single and mixed sizes', () => {
  const outer = rectangle(0, 0, 80, 50);
  const single = [sizes[1]];

  const right = placeDensityGradient({ outer, sizes: single, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', direction: 'right', startDensity: 100, endDensity: 15, seed: 2 });
  assert.ok(right.filter((s) => s.x < 25).length > right.filter((s) => s.x > 55).length);
  assert.equal(checkClearances(right, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);

  const left = placeDensityGradient({ outer, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', direction: 'left', startDensity: 100, endDensity: 15, seed: 2 });
  assert.ok(left.filter((s) => s.x > 55).length > left.filter((s) => s.x < 25).length);
  assert.equal(checkClearances(left, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);

  const down = placeDensityGradient({ outer, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', direction: 'down', startDensity: 100, endDensity: 15, seed: 2 });
  assert.ok(down.filter((s) => s.y < 18).length > down.filter((s) => s.y > 32).length);
  assert.equal(checkClearances(down, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);

  const up = placeDensityGradient({ outer, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', direction: 'up', startDensity: 100, endDensity: 15, seed: 2 });
  assert.ok(up.filter((s) => s.y > 32).length > up.filter((s) => s.y < 18).length);
  assert.equal(checkClearances(up, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);
});

test('size gradient shifts average stone size along direction while preserving exact diameters and clearances', () => {
  const outer = rectangle(0, 0, 90, 45);
  const holes = [rectangle(40, 18, 50, 27)];
  const placed = placeSizeGradient({ outer, holes, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', direction: 'right', seed: 4 });

  const leftHalf = placed.filter((s) => s.x < 35);
  const rightHalf = placed.filter((s) => s.x > 55);
  const avg = (arr) => arr.reduce((sum, s) => sum + s.stoneDiameter, 0) / arr.length;

  assert.ok(leftHalf.length > 0 && rightHalf.length > 0);
  assert.ok(avg(leftHalf) > avg(rightHalf));
  assert.equal(checkClearances(placed, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);
  for (const s of placed) {
    const spec = sizes.find((x) => x.id === s.id);
    assert.equal(s.stoneDiameter, spec.stoneDiameter);
    assert.equal(s.holeDiameter, spec.holeDiameter);
  }
});

test('large designs adapt both candidate grids and respect an oblique density axis',()=>{
  const stones=placeDensityGradient({outer:rectangle(0,0,360,250),sizes,gap:0.4,
    gapBasis:'stone',step:0.5,axis:{start:{x:60,y:40},end:{x:300,y:210}}});
  assert.ok(stones.filter(p=>p.x<180 && p.y<125).length > 2*stones.filter(p=>p.x>180 && p.y>125).length);
  assert.ok(stones.every(p=>sizes.some(s=>s.id===p.id && s.stoneDiameter===p.stoneDiameter)));
});

test('Poisson gradient reaches zero outside the drawn endpoint, respects holes and repeats',()=>{
  const input={outer:rectangle(0,0,80,50),holes:[rectangle(20,12,30,24)],sizes,gap:0.4,gapBasis:'stone',
    axis:{start:{x:10,y:20},end:{x:50,y:20}},startDensity:100,endDensity:0};
  const stones=placeDensityGradient(input);
  assert.deepEqual(stones,placeDensityGradient(input));
  assert.ok(stones.length>20 && stones.every(p=>p.x<50 && !(p.x>20 && p.x<30 && p.y>12 && p.y<24)));
  assert.equal(checkClearances(stones,{stoneGap:0.4,holeGap:0}).stone.violations,0);
  assert.deepEqual(placeDensityGradient({...input,startDensity:0}),[]);
});
