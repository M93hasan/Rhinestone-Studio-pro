import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  placeWavyRows,
  placeMosaic,
  placeSteppedRings,
  placeRegional,
  placeMultipleLines,
} from './extended-layouts.mjs';
import { checkClearances } from './clearance.mjs';
import { inside, edgeDistance } from './geometry.mjs';

const outer = [
  { x: 0, y: 0 },
  { x: 70, y: 0 },
  { x: 70, y: 60 },
  { x: 0, y: 60 },
];
const holes = [
  [
    { x: 30, y: 25 },
    { x: 40, y: 25 },
    { x: 40, y: 35 },
    { x: 30, y: 35 },
  ],
];
const sizes = [
  { id: 'large', stoneDiameter: 4, holeDiameter: 4 },
  { id: 'small', stoneDiameter: 2.4, holeDiameter: 2.4 },
];
const common = { outer, holes, sizes, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole' };

const valid = (stones) => {
  assert.ok(stones.length > 0);
  assert.equal(checkClearances(stones, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);
  for (const s of stones) {
    assert.ok(inside(s, outer));
    assert.ok(!inside(s, holes[0]));
    assert.ok(edgeDistance(s, outer) + 1e-8 >= s.holeDiameter / 2 + 0.8);
    assert.ok(edgeDistance(s, holes[0]) + 1e-8 >= s.holeDiameter / 2 + 0.8);
  }
};

test('wave and zigzag rows are distinct and respect holes and spacing', () => {
  const a = placeWavyRows({ ...common, size: sizes[0], amplitude: 3, wavelength: 18 });
  const b = placeWavyRows({ ...common, size: sizes[0], amplitude: 3, wavelength: 18, zigzag: true });
  valid(a);
  valid(b);
  assert.notDeepEqual(a, b);
});

test('mosaic alternates selected sizes and stepped rings use original diameters', () => {
  const a = placeMosaic(common);
  const b = placeSteppedRings(common);
  valid(a);
  valid(b);
  for (const arr of [a, b]) {
    assert.deepEqual(new Set(arr.map((s) => s.id)), new Set(['small', 'large']));
  }
  for (const s of b) {
    assert.equal(s.stoneDiameter, sizes.find((x) => x.id === s.id).stoneDiameter);
  }
});

test('regional layouts work on both vertical and horizontal halves with boundary and cross-zone spacing', () => {
  const v = placeRegional({ ...common, axis: 'vertical', split: 50, first: 'grid', second: 'honeycomb' });
  valid(v);
  assert.ok(v.some((s) => s.x < 35));
  assert.ok(v.some((s) => s.x > 35));

  const h = placeRegional({ ...common, axis: 'horizontal', split: 45, first: 'natural-mixed', second: 'grid' });
  valid(h);
  assert.ok(h.some((s) => s.y < 27));
  assert.ok(h.some((s) => s.y > 27));
});

test('multiple line rows retain spacing on both sides and reject invalid row counts', () => {
  const a = placeMultipleLines({
    rings: [{ points: [{ x: 0, y: 0 }, { x: 50, y: 0 }], closed: false }],
    size: sizes[0],
    gap: 0.4,
    gapBasis: 'hole',
    rowCount: 3,
    lineOffset: 1,
    side: 'both',
  });
  assert.ok(a.length > 20);
  assert.equal(checkClearances(a, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);
  assert.equal(new Set(a.map((s) => s.y)).size, 6);

  assert.throws(() =>
    placeMultipleLines({
      rings: [{ points: [{ x: 0, y: 0 }, { x: 50, y: 0 }], closed: false }],
      size: sizes[0],
      gap: 0.4,
      gapBasis: 'hole',
      rowCount: 6,
    }),
  );
});
