import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeBorderAndFill } from './border-fill-placement.mjs';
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

test('border-and-fill frames outer and holes first and fills interior without collisions for all 3 fill types', () => {
  const outer = rectangle(0, 0, 56, 56);
  const holes = [rectangle(22, 22, 34, 34)];

  for (const fillType of ['natural-mixed', 'grid', 'honeycomb']) {
    const stones = placeBorderAndFill({
      outer,
      holes,
      borderSize: sizes[0],
      fillType,
      fillSizes: sizes,
      fillSize: sizes[1],
      gap: 0.4,
      edgeGap: 0.8,
      gapBasis: 'hole',
      step: 1.2,
      seed: 1,
    });

    assert.ok(stones.some((s) => s.id === 'ss16'), `${fillType} should have border ss16 stones`);
    assert.ok(
      stones.some((s) => s.id === (fillType === 'natural-mixed' ? 'ss6' : 'ss10')),
      `${fillType} should have interior fill stones`,
    );
    assert.equal(checkClearances(stones, { stoneGap: 0.4, holeGap: 0.4 }).hole.violations, 0);

    for (const s of stones) {
      const req = s.holeDiameter / 2 + 0.8;
      assert.ok(s.x >= req - 1e-8 && s.x <= 56 - req + 1e-8);
      assert.ok(s.y >= req - 1e-8 && s.y <= 56 - req + 1e-8);
      const hdx = Math.max(22 - s.x, 0, s.x - 34);
      const hdy = Math.max(22 - s.y, 0, s.y - 34);
      assert.ok(Math.hypot(hdx, hdy) >= req - 1e-8);
    }
  }
});
