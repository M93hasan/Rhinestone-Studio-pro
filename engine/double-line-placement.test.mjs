import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeDoubleLine } from './double-line-placement.mjs';
import { checkClearances } from './clearance.mjs';

const ss10 = { id: 'ss10', stoneDiameter: 2.8, holeDiameter: 3.0 };

test('double-line places parallel rows on both sides of open line and respects single-side selection', () => {
  const openLine = [
    { x: 0, y: 20 },
    { x: 30, y: 20 },
    { x: 45, y: 5 },
    { x: 70, y: 20 },
  ];

  const both = placeDoubleLine({
    rings: [{ points: openLine, closed: false }],
    size: ss10,
    gap: 0.4,
    gapBasis: 'hole',
    lineOffset: 1.2,
    side: 'both',
  });
  const leftOnly = placeDoubleLine({
    rings: [{ points: openLine, closed: false }],
    size: ss10,
    gap: 0.4,
    gapBasis: 'hole',
    lineOffset: 1.2,
    side: 'left',
  });
  const rightOnly = placeDoubleLine({
    rings: [{ points: openLine, closed: false }],
    size: ss10,
    gap: 0.4,
    gapBasis: 'hole',
    lineOffset: 1.2,
    side: 'right',
  });

  assert.ok(both.length > leftOnly.length);
  assert.ok(both.length > rightOnly.length);
  assert.ok(leftOnly.some((s) => s.y > 20));
  assert.ok(rightOnly.some((s) => s.y < 20));
  assert.equal(checkClearances(both, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);
});

test('double-line prevents collisions in acute hairpin turns and tiny line offsets', () => {
  const hairpin = [
    { x: 0, y: 0 },
    { x: 40, y: 18 },
    { x: 0, y: 24 },
  ];
  const stones = placeDoubleLine({
    rings: [{ points: hairpin, closed: false }],
    size: ss10,
    gap: 0.4,
    gapBasis: 'hole',
    lineOffset: 0.0,
    side: 'both',
  });
  assert.ok(stones.length > 0);
  assert.equal(checkClearances(stones, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);
});
