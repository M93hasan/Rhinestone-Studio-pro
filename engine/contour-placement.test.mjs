import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeContourStones } from './contour-placement.mjs';
import { checkClearances } from './clearance.mjs';

const rectangle = (x1, y1, x2, y2) => [
  { x: x1, y: y1 },
  { x: x2, y: y1 },
  { x: x2, y: y2 },
  { x: x1, y: y2 },
];

const circle = (cx, cy, r, segments = 48) =>
  Array.from({ length: segments }, (_, i) => {
    const a = (i / segments) * Math.PI * 2;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  });

const ss10 = { id: 'ss10', stoneDiameter: 2.8, holeDiameter: 3.0 };

test('places stones strictly inside outer boundary and outside hole boundary', () => {
  const outer = circle(42, 42, 40, 48);
  const hole = circle(42, 42, 18, 36).reverse();
  const gap = 0.4;
  const edgeGap = 0.8;
  const stones = placeContourStones({ outer, holes: [hole], size: ss10, gap, edgeGap, gapBasis: 'hole' });

  assert(stones.length > 30);
  const distances = stones.map((s) => Math.hypot(s.x - 42, s.y - 42));
  // Both outer inner-border (~37.7 mm) and hole outer-border (~20.3 mm) must be populated
  assert(distances.some((d) => d > 35 && d < 39));
  assert(distances.some((d) => d > 19.5 && d < 22));
  // Strict hole & outer boundary check
  const req = ss10.holeDiameter / 2 + edgeGap;
  for (const d of distances) {
    assert(d <= 40 - req + 0.15, `outer boundary exceeded: ${d}`);
    assert(d >= 18 + req - 0.15, `hole boundary violated: ${d}`);
  }
  const clr = checkClearances(stones, { stoneGap: gap, holeGap: gap });
  assert.equal(clr.stone.violations, 0);
  assert.equal(clr.hole.violations, 0);
});

test('respects sharp corners, exact diameters, and deterministic output', () => {
  const outer = rectangle(0, 0, 40, 30);
  const hole = rectangle(14, 10, 26, 20);
  const stones = placeContourStones({ outer, holes: [hole], size: ss10, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole' });

  assert(stones.length > 20);
  const req = ss10.holeDiameter / 2 + 0.8;
  for (const s of stones) {
    assert.equal(s.stoneDiameter, 2.8);
    assert.equal(s.holeDiameter, 3.0);
    assert(s.x >= req - 1e-8 && s.x <= 40 - req + 1e-8);
    assert(s.y >= req - 1e-8 && s.y <= 30 - req + 1e-8);
    const dx = Math.max(14 - s.x, 0, s.x - 26);
    const dy = Math.max(10 - s.y, 0, s.y - 20);
    assert(Math.hypot(dx, dy) >= req - 1e-8);
  }
  assert.deepEqual(
    stones,
    placeContourStones({ outer, holes: [hole], size: ss10, gap: 0.4, edgeGap: 0.8, gapBasis: 'hole' }),
  );
});

test('rejects invalid polygon, gapBasis, and rings settings', () => {
  const outer = rectangle(0, 0, 20, 20);
  assert.throws(() => placeContourStones({ outer, size: ss10, gap: 0.4, gapBasis: 'invalid' }));
  assert.throws(() => placeContourStones({ outer, size: ss10, gap: -1, gapBasis: 'hole' }));
  assert.throws(() => placeContourStones({ outer, size: ss10, gap: 0.4, gapBasis: 'hole', rings: 0 }));
});
