import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  placeCircularRings,
  placeDiagonalRows,
  placeRadialOutward,
  placeSpiralStones,
} from './pattern-placement.mjs';
import { checkClearances } from './clearance.mjs';

const rectangle = (x1, y1, x2, y2) => [
  { x: x1, y: y1 },
  { x: x2, y: y1 },
  { x: x2, y: y2 },
  { x: x1, y: y2 },
];

const ss10 = { id: 'ss10', stoneDiameter: 2.8, holeDiameter: 3.0 };
const sizes = [
  { id: 'ss16', stoneDiameter: 4.0, holeDiameter: 4.2 },
  ss10,
  { id: 'ss6', stoneDiameter: 2.0, holeDiameter: 2.2 },
];

test('diagonal rows respect angle, row gap, hole clearance, and interior holes', () => {
  const outer = rectangle(0, 0, 50, 50);
  const holes = [rectangle(20, 20, 30, 30)];
  const tight = placeDiagonalRows({ outer, holes, size: ss10, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', angleDeg: 45, rowGap: 0.4 });
  const spaced = placeDiagonalRows({ outer, holes, size: ss10, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', angleDeg: 45, rowGap: 2.5 });

  assert.ok(tight.length > spaced.length);
  assert.ok(spaced.length > 0);
  assert.equal(checkClearances(tight, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);
  assert.equal(checkClearances(spaced, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);
  for (const s of tight) {
    const req = s.holeDiameter / 2 + 0.8;
    const hdx = Math.max(20 - s.x, 0, s.x - 30);
    const hdy = Math.max(20 - s.y, 0, s.y - 30);
    assert.ok(Math.hypot(hdx, hdy) >= req - 1e-8);
  }
});

test('circular rings and spiral respect center offset, ring gap, holes, and issue warnings on unsuitable shapes', () => {
  const outer = rectangle(0, 0, 60, 60);
  const holes = [rectangle(25, 25, 35, 35)];

  const rings = placeCircularRings({ outer, holes, size: ss10, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', ringGap: 1.0 });
  const spiral = placeSpiralStones({ outer, holes, size: ss10, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', ringGap: 1.0 });

  assert.ok(rings.stones.length > 30);
  assert.ok(spiral.stones.length > 30);
  assert.equal(checkClearances(rings.stones, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);
  assert.equal(checkClearances(spiral.stones, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);

  // Tiny polygon triggers clear Turkish warning rather than throwing
  const tiny = rectangle(0, 0, 2, 2);
  const tinyResult = placeCircularRings({ outer: tiny, size: ss10, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole' });
  assert.equal(tinyResult.stones.length, 0);
  assert.match(tinyResult.warning ?? '', /uygun alan/i);
});

test('radial outward supports density, radial direction, single/multi sizes, and clearances', () => {
  const outer = rectangle(0, 0, 60, 60);
  const centerDense = placeRadialOutward({
    outer,
    sizes,
    gap: 0.4,
    edgeGap: 0.8,
    gapBasis: 'hole',
    density: 80,
    radialDirection: 'center-dense',
    seed: 1,
  });
  const lowDensity = placeRadialOutward({
    outer,
    sizes: [ss10],
    gap: 0.4,
    edgeGap: 0.8,
    gapBasis: 'hole',
    density: 35,
    radialDirection: 'uniform',
    seed: 1,
  });

  assert.ok(centerDense.stones.length > lowDensity.stones.length);
  assert.equal(checkClearances(centerDense.stones, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);
  assert.equal(checkClearances(lowDensity.stones, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);
});
