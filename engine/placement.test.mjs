import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeStones } from './placement.mjs';

const rectangle = (x1, y1, x2, y2) => [{x:x1,y:y1},{x:x2,y:y1},{x:x2,y:y2},{x:x1,y:y2}];
const config = {outer: rectangle(0,0,20,20), holes:[rectangle(8,8,12,12)], sizes:[{id:'large',stoneDiameter:4,holeDiameter:4.2},{id:'small',stoneDiameter:2,holeDiameter:2.2}], gap:0.4, edgeGap:0.3, gapBasis:'hole', step:0.5, seed:42};

test('maintains selected diameters, separation, boundary and hole clearance', () => {
  const stones = placeStones(config);
  assert(stones.some(s => s.id === 'large') && stones.some(s => s.id === 'small'));
  for (const [i, a] of stones.entries()) {
    const r = a.holeDiameter / 2 + config.edgeGap;
    assert(a.x >= r - 1e-8 && a.x <= 20-r+1e-8 && a.y >= r-1e-8 && a.y <= 20-r+1e-8);
    const dx = Math.max(8-a.x,0,a.x-12), dy = Math.max(8-a.y,0,a.y-12);
    assert(Math.hypot(dx,dy) >= r-1e-8);
    assert.equal(a.holeDiameter, a.id === 'large' ? 4.2 : 2.2);
    for (const b of stones.slice(i+1)) assert(Math.hypot(a.x-b.x,a.y-b.y) >= (a.holeDiameter+b.holeDiameter)/2+config.gap-1e-8);
  }
  assert.deepEqual(stones, placeStones(config));
});

test('requires explicit gap basis and rejects invalid settings', () => {
  assert.throws(() => placeStones({...config, gapBasis:undefined}));
  assert.throws(() => placeStones({...config, step:0}));
  assert.throws(() => placeStones({...config, gap:-1}));
});

test('can recompute using only remaining size', () => {
  const stones = placeStones({...config, sizes:[config.sizes[1]], gapBasis:'stone'});
  assert(stones.length > 0 && stones.every(s => s.id === 'small'));
});

test('mixed sizes remain separated across spatial cell boundaries', () => {
  const stones = placeStones({...config, outer:rectangle(0,0,60,45), holes:[], step:0.8, gapBasis:'stone'});
  assert(stones.length > 100);
  for (const [i, a] of stones.entries()) for (const b of stones.slice(i+1)) {
    assert(Math.hypot(a.x-b.x,a.y-b.y) >= (a.stoneDiameter+b.stoneDiameter)/2+config.gap-1e-8);
  }
});

test('shifted grid fills more gaps without moving previously placed stones', () => {
  const settings = {...config, outer:rectangle(0,0,30,30), holes:[], step:1, gapBasis:'stone'};
  const first = placeStones({...settings, refine:false});
  const refined = placeStones(settings);
  assert(refined.length > first.length);
  assert.deepEqual(refined.slice(0, first.length), first);
  for (const [i, a] of refined.entries()) for (const b of refined.slice(i+1)) {
    assert(Math.hypot(a.x-b.x,a.y-b.y) >= (a.stoneDiameter+b.stoneDiameter)/2+settings.gap-1e-8);
  }
});

test('rejects invalid self crossing, touching and overlapping boundaries', () => {
  const bow = [{x:0,y:0},{x:20,y:20},{x:0,y:20},{x:20,y:0}];
  assert.throws(() => placeStones({...config, outer:bow, holes:[]}));
  assert.throws(() => placeStones({...config, holes:[rectangle(18,8,22,12)]}));
  assert.throws(() => placeStones({...config, holes:[rectangle(4,4,10,10),rectangle(8,8,12,12)]}));
  assert.throws(() => placeStones({...config, holes:[rectangle(4,4,15,15),rectangle(6,6,8,8)]}));
  assert.throws(() => placeStones({...config, holes:[rectangle(30,30,35,35)]}));
});

test('accepts explicitly closed polygon rings without changing the inputs', () => {
  const outer = [...config.outer, {...config.outer[0]}];
  const holes = config.holes.map(r => [...r, {...r[0]}]);
  assert.deepEqual(placeStones({...config, outer, holes}), placeStones(config));
  assert.equal(outer.length, 5);
});

test('fills suitable pockets between large stones with smaller stones while keeping exact diameters and clearances', () => {
  const mixedSizes = [
    { id: 'ss16', stoneDiameter: 4.0, holeDiameter: 4.2 },
    { id: 'ss10', stoneDiameter: 2.8, holeDiameter: 3.0 },
    { id: 'ss6', stoneDiameter: 2.0, holeDiameter: 2.2 },
  ];
  const opts = {
    outer: rectangle(0, 0, 50, 40),
    holes: [rectangle(20, 15, 30, 25)],
    sizes: mixedSizes,
    gap: 0.4,
    edgeGap: 0.8,
    gapBasis: 'hole',
    step: 1.5,
    seed: 7,
  };
  const coarse = placeStones({ ...opts, refine: false });
  const refined = placeStones({ ...opts, refine: true });
  const smallCoarse = coarse.filter((s) => s.id === 'ss6').length;
  const smallRefined = refined.filter((s) => s.id === 'ss6').length;

  assert(smallRefined > smallCoarse, `expected tangent pockets to increase ss6 count (${smallCoarse} -> ${smallRefined})`);
  assert.deepEqual(refined.slice(0, coarse.length), coarse);
  for (const [i, a] of refined.entries()) {
    const spec = mixedSizes.find((s) => s.id === a.id);
    assert.equal(a.stoneDiameter, spec.stoneDiameter);
    assert.equal(a.holeDiameter, spec.holeDiameter);
    const req = a.holeDiameter / 2 + opts.edgeGap;
    assert(a.x >= req - 1e-8 && a.x <= 50 - req + 1e-8 && a.y >= req - 1e-8 && a.y <= 40 - req + 1e-8);
    const dx = Math.max(20 - a.x, 0, a.x - 30);
    const dy = Math.max(15 - a.y, 0, a.y - 25);
    assert(Math.hypot(dx, dy) >= req - 1e-8);
    for (const b of refined.slice(i + 1)) {
      assert(Math.hypot(a.x - b.x, a.y - b.y) >= (a.holeDiameter + b.holeDiameter) / 2 + opts.gap - 1e-8);
      assert(Math.hypot(a.x - b.x, a.y - b.y) >= (a.stoneDiameter + b.stoneDiameter) / 2 + opts.gap - 1e-8);
    }
  }
});
