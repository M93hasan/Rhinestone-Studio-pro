import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeStones } from './placement.mjs';
import { checkClearances } from './clearance.mjs';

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

test('fills gaps with small stones across mixed catalog sizes while keeping exact diameters and 0.4 mm gap', () => {
  const catalog = [
    { id: 'ss6', stoneDiameter: 2.0, holeDiameter: 2.2 },
    { id: 'ss10', stoneDiameter: 2.8, holeDiameter: 3.0 },
    { id: 'ss16', stoneDiameter: 4.0, holeDiameter: 4.2 },
    { id: 'ss20', stoneDiameter: 4.8, holeDiameter: 5.0 },
  ];
  const lookup = new Map(catalog.map(s => [s.id, s]));
  const outer = rectangle(0, 0, 36, 36);
  const holes = [rectangle(14, 14, 22, 22)];
  for (const gapBasis of ['stone', 'hole']) {
    const base = placeStones({ outer, holes, sizes: catalog, gap: 0.4, edgeGap: 0.8, gapBasis, step: 1.5, seed: 42, refine: false });
    const refined = placeStones({ outer, holes, sizes: catalog, gap: 0.4, edgeGap: 0.8, gapBasis, step: 1.5, seed: 42, refine: true });
    assert.ok(refined.length > base.length);
    assert.deepEqual(refined.slice(0, base.length), base);
    assert.ok(refined.some(s => s.id === 'ss20') && refined.some(s => s.id === 'ss6'));

    const report = checkClearances(refined, { stoneGap: 0.4, holeGap: 0.4 });
    assert.equal(report[gapBasis].violations, 0);

    for (const s of refined) {
      const spec = lookup.get(s.id);
      assert.equal(s.stoneDiameter, spec.stoneDiameter);
      assert.equal(s.holeDiameter, spec.holeDiameter);
      const r = (gapBasis === 'stone' ? s.stoneDiameter : s.holeDiameter) / 2 + 0.8;
      assert.ok(s.x >= r - 1e-8 && s.x <= 36 - r + 1e-8 && s.y >= r - 1e-8 && s.y <= 36 - r + 1e-8);
      const dx = Math.max(14 - s.x, 0, s.x - 22);
      const dy = Math.max(14 - s.y, 0, s.y - 22);
      assert.ok(Math.hypot(dx, dy) >= r - 1e-8);
    }

    // Verify no missed SS6 pocket remains on a fine 0.25 mm probe grid.
    const ss6Diam = gapBasis === 'stone' ? 2.0 : 2.2;
    const ss6Req = ss6Diam / 2 + 0.8;
    for (let y = ss6Req; y <= 36 - ss6Req; y += 0.25) {
      for (let x = ss6Req; x <= 36 - ss6Req; x += 0.25) {
        if (x > 14 && x < 22 && y > 14 && y < 22) continue;
        const hdx = Math.max(14 - x, 0, x - 22), hdy = Math.max(14 - y, 0, y - 22);
        if (Math.hypot(hdx, hdy) + 1e-9 < ss6Req) continue;
        const blocked = refined.some(s => {
          const d = gapBasis === 'stone' ? s.stoneDiameter : s.holeDiameter;
          return Math.hypot(s.x - x, s.y - y) + 1e-9 < (d + ss6Diam) / 2 + 0.4;
        });
        assert.ok(blocked, `Unexpected empty SS6 pocket at (${x}, ${y}) for gapBasis=${gapBasis}`);
      }
    }
  }
});

test('tucks small stones into sharp star tips and rejects malformed null inputs', () => {
  const star = [];
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? 43 : 19;
    star.push({ x: Number((45 + Math.cos(a) * r).toFixed(2)), y: Number((45 + Math.sin(a) * r).toFixed(2)) });
  }
  const sizes = [
    { id: 'ss6', stoneDiameter: 2.0, holeDiameter: 2.2 },
    { id: 'ss10', stoneDiameter: 2.8, holeDiameter: 3.0 },
    { id: 'ss20', stoneDiameter: 4.8, holeDiameter: 5.0 },
  ];
  const base = placeStones({ outer: star, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'stone', step: 1.5, seed: 7, refine: false });
  const refined = placeStones({ outer: star, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'stone', step: 1.5, seed: 7, refine: true });
  assert.ok(refined.length > base.length);
  assert.ok(refined.filter(s => s.id === 'ss6').length > base.filter(s => s.id === 'ss6').length);
  assert.deepEqual(refined.slice(0, base.length), base);
  assert.equal(checkClearances(refined, { stoneGap: 0.4, holeGap: 0.4 }).stone.violations, 0);

  // Acute narrow tip where coarse grid misses the tip apex completely.
  const wedge = [{ x: 10, y: 0 }, { x: 16, y: 24 }, { x: 4, y: 24 }];
  const wedgeBase = placeStones({ outer: wedge, sizes: [sizes[0]], gap: 0.4, edgeGap: 0.4, gapBasis: 'stone', step: 2.5, seed: 1, refine: false });
  const wedgeRefined = placeStones({ outer: wedge, sizes: [sizes[0]], gap: 0.4, edgeGap: 0.4, gapBasis: 'stone', step: 2.5, seed: 1, refine: true });
  assert.ok(wedgeRefined.length > wedgeBase.length);
  assert.ok(wedgeRefined.some(s => s.y < 7));
  assert.equal(checkClearances(wedgeRefined, { stoneGap: 0.4, holeGap: 0.4 }).stone.violations, 0);

  assert.throws(() => placeStones({ ...config, outer: [null, { x: 10, y: 0 }, { x: 0, y: 10 }] }), /Invalid coordinates/);
  assert.throws(() => placeStones({ ...config, sizes: [null] }), /Invalid sizes/);
  assert.throws(() => placeStones({ ...config, refine: 'yes' }), /Invalid settings/);
  assert.throws(() => placeStones({ ...config, ratios: [] }), /Invalid ratios/);
});

test('ratio-guided placement achieves requested count shares across 50/30/20, 20/30/50, 10/80/10, 0/50/50, and 100/0/0 with zero violations', () => {
  const sizes = [
    { id: 'ss6', stoneDiameter: 2.0, holeDiameter: 2.2 },
    { id: 'ss10', stoneDiameter: 2.8, holeDiameter: 3.0 },
    { id: 'ss16', stoneDiameter: 4.0, holeDiameter: 4.2 },
  ];
  const outer = rectangle(0, 0, 60, 60);
  const holes = [rectangle(25, 25, 35, 35)];

  const cases = [
    { ratios: { ss6: 50, ss10: 30, ss16: 20 }, maxDiff: 7 },
    { ratios: { ss6: 20, ss10: 30, ss16: 50 }, maxDiff: 9 },
    { ratios: { ss6: 10, ss10: 80, ss16: 10 }, maxDiff: 7 },
    { ratios: { ss6: 0, ss10: 50, ss16: 50 }, maxDiff: 7 },
    { ratios: { ss6: 100, ss10: 0, ss16: 0 }, maxDiff: 0.1 },
  ];

  for (const c of cases) {
    const stones = placeStones({
      outer,
      holes,
      sizes,
      gap: 0.4,
      edgeGap: 0.8,
      gapBasis: 'hole',
      step: 1.5,
      seed: 1,
      ratios: c.ratios,
    });
    assert.ok(stones.length > 50);
    assert.deepEqual(stones, placeStones({
      outer,
      holes,
      sizes,
      gap: 0.4,
      edgeGap: 0.8,
      gapBasis: 'hole',
      step: 1.5,
      seed: 1,
      ratios: c.ratios,
    }));

    const clearance = checkClearances(stones, { holeGap: 0.4 });
    assert.equal(clearance.hole.violations, 0);

    const counts = { ss6: 0, ss10: 0, ss16: 0 };
    for (const s of stones) {
      counts[s.id]++;
      const spec = sizes.find((x) => x.id === s.id);
      assert.equal(s.stoneDiameter, spec.stoneDiameter);
      assert.equal(s.holeDiameter, spec.holeDiameter);
      const req = s.holeDiameter / 2 + 0.8;
      assert.ok(s.x >= req - 1e-8 && s.x <= 60 - req + 1e-8 && s.y >= req - 1e-8 && s.y <= 60 - req + 1e-8);
      const dx = Math.max(25 - s.x, 0, s.x - 35);
      const dy = Math.max(25 - s.y, 0, s.y - 35);
      assert.ok(Math.hypot(dx, dy) >= req - 1e-8);
    }

    const totalWeight = c.ratios.ss6 + c.ratios.ss10 + c.ratios.ss16;
    for (const id of ['ss6', 'ss10', 'ss16']) {
      if (c.ratios[id] === 0) {
        assert.equal(counts[id], 0, `expected 0 stones for zero-ratio ${id}`);
      } else {
        const targetPct = (c.ratios[id] / totalWeight) * 100;
        const actualPct = (counts[id] / stones.length) * 100;
        assert.ok(
          Math.abs(actualPct - targetPct) <= c.maxDiff,
          `ratio ${JSON.stringify(c.ratios)} ${id}: target ${targetPct.toFixed(1)}% vs actual ${actualPct.toFixed(1)}%`
        );
      }
    }
  }

  // All 0% returns empty array cleanly
  assert.deepEqual(
    placeStones({ outer, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', step: 1.5, seed: 1, ratios: { ss6: 0, ss10: 0, ss16: 0 } }),
    []
  );
});

