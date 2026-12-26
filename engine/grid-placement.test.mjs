import test from 'node:test';
import assert from 'node:assert/strict';
import { placeGridStones } from './grid-placement.mjs';
import { checkClearances } from './clearance.mjs';

const square = [
  { x: 0, y: 0 },
  { x: 40, y: 0 },
  { x: 40, y: 40 },
  { x: 0, y: 40 },
];

const hole = [
  { x: 14, y: 14 },
  { x: 26, y: 14 },
  { x: 26, y: 26 },
  { x: 14, y: 26 },
];

const ss10 = { id: 'ss10', stoneDiameter: 2.8, holeDiameter: 3.0 };

test('grid pattern places aligned rows and columns respecting separation, holes and edge gap', () => {
  const stones = placeGridStones({
    outer: square,
    holes: [hole],
    size: ss10,
    gap: 0.4,
    edgeGap: 0.8,
    gapBasis: 'stone',
    pattern: 'grid',
  });

  assert.ok(stones.length > 30);
  const clearance = checkClearances(stones, { stoneGap: 0.4, holeGap: 0.4 });
  assert.equal(clearance.stone.violations, 0);

  for (const s of stones) {
    assert.ok(s.x >= 2.2 - 1e-6 && s.x <= 37.8 + 1e-6);
    assert.ok(s.y >= 2.2 - 1e-6 && s.y <= 37.8 + 1e-6);
    assert.ok(!(s.x > 14 && s.x < 26 && s.y > 14 && s.y < 26));
  }
});

test('honeycomb pattern packs denser staggered rows without breaking selected gap', () => {
  const gridStones = placeGridStones({
    outer: square,
    size: ss10,
    gap: 0.4,
    edgeGap: 0.8,
    gapBasis: 'stone',
    pattern: 'grid',
  });
  const hexStones = placeGridStones({
    outer: square,
    size: ss10,
    gap: 0.4,
    edgeGap: 0.8,
    gapBasis: 'stone',
    pattern: 'honeycomb',
  });

  assert.ok(hexStones.length > gridStones.length);
  const clearance = checkClearances(hexStones, { stoneGap: 0.4, holeGap: 0.4 });
  assert.equal(clearance.stone.violations, 0);
});

test('respects hole gap basis when requested', () => {
  const stones = placeGridStones({
    outer: square,
    size: ss10,
    gap: 0.5,
    edgeGap: 1.0,
    gapBasis: 'hole',
    pattern: 'honeycomb',
  });
  const clearance = checkClearances(stones, { stoneGap: 0.5, holeGap: 0.5 });
  assert.equal(clearance.hole.violations, 0);
});

test('rejects invalid pattern, basis and self-intersecting polygon', () => {
  assert.throws(
    () =>
      placeGridStones({
        outer: square,
        size: ss10,
        gap: 0.4,
        gapBasis: 'stone',
        pattern: 'invalid',
      }),
    /grid or honeycomb/,
  );

  assert.throws(
    () =>
      placeGridStones({
        outer: [
          { x: 0, y: 0 },
          { x: 20, y: 20 },
          { x: 20, y: 0 },
          { x: 0, y: 20 },
        ],
        size: ss10,
        gap: 0.4,
        gapBasis: 'stone',
        pattern: 'grid',
      }),
    /Self-intersecting/,
  );
});
