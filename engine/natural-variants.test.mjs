import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeNaturalSparse, placeFreeMix } from './natural-variants.mjs';
import { placeStones } from './placement.mjs';
import { checkClearances } from './clearance.mjs';

const rectangle = (x1, y1, x2, y2) => [
  { x: x1, y: y1 },
  { x: x2, y: y1 },
  { x: x2, y: y2 },
  { x: x1, y: y2 },
];

const sizes = [
  { id: 'ss16', stoneDiameter: 4.0, holeDiameter: 4.2 },
  { id: 'ss10', stoneDiameter: 2.8, holeDiameter: 3.0 },
  { id: 'ss6', stoneDiameter: 2.0, holeDiameter: 2.2 },
];

test('natural sparse decreases stone count via spacing while keeping exact diameters and clearances', () => {
  const outer = rectangle(0, 0, 50, 50);
  const holes = [rectangle(20, 20, 30, 30)];

  const dense = placeStones({ outer, holes, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', step: 1.5, seed: 3 });
  const sparse80 = placeNaturalSparse({ outer, holes, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', density: 80, seed: 3 });
  const sparse30 = placeNaturalSparse({ outer, holes, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', density: 30, seed: 3 });

  assert.ok(sparse80.length < dense.length);
  assert.ok(sparse30.length < sparse80.length);
  assert.ok(sparse30.length > 0);
  assert.deepEqual(sparse80, placeNaturalSparse({ outer, holes, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', density: 80, seed: 3 }));

  for (const list of [sparse80, sparse30]) {
    assert.equal(checkClearances(list, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);
    for (const s of list) {
      const spec = sizes.find((x) => x.id === s.id);
      assert.equal(s.stoneDiameter, spec.stoneDiameter);
      assert.equal(s.holeDiameter, spec.holeDiameter);
      const req = s.holeDiameter / 2 + 0.8;
      assert.ok(s.x >= req - 1e-8 && s.x <= 50 - req + 1e-8);
      assert.ok(s.y >= req - 1e-8 && s.y <= 50 - req + 1e-8);
      const hdx = Math.max(20 - s.x, 0, s.x - 30);
      const hdy = Math.max(20 - s.y, 0, s.y - 30);
      assert.ok(Math.hypot(hdx, hdy) >= req - 1e-8);
    }
  }
});

test('free mix uses multiple sizes deterministically by seed and respects density and clearances', () => {
  const outer = rectangle(0, 0, 45, 45);
  const a1 = placeFreeMix({ outer, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', density: 85, seed: 5 });
  const a2 = placeFreeMix({ outer, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', density: 85, seed: 5 });
  const b = placeFreeMix({ outer, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', density: 85, seed: 6 });
  const low = placeFreeMix({ outer, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', density: 30, seed: 5 });

  assert.deepEqual(a1, a2);
  assert.notDeepEqual(a1, b);
  assert.ok(low.length < a1.length);
  assert.ok(sizes.every((sz) => a1.some((s) => s.id === sz.id)));
  assert.equal(checkClearances(a1, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);
  assert.equal(checkClearances(low, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);
});
