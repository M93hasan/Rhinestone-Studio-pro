/**
 * Checks pairwise edge clearances for both physical stones and cut holes.
 * Distances are millimetres. This does not check shape boundaries or machine tolerances.
 */
export function checkClearances(stones, { stoneGap = 0, holeGap = 0, maxExamples = 50 } = {}) {
  if (!Array.isArray(stones) || stones.some(s => !s || !Number.isFinite(s.x) || !Number.isFinite(s.y) ||
      !Number.isFinite(s.stoneDiameter) || s.stoneDiameter <= 0 ||
      !Number.isFinite(s.holeDiameter) || s.holeDiameter <= 0)) throw new Error('Invalid stones');
  if (!Number.isFinite(stoneGap) || stoneGap < 0 || !Number.isFinite(holeGap) || holeGap < 0 ||
      !Number.isSafeInteger(maxExamples) || maxExamples < 0 || maxExamples > 1000) throw new Error('Invalid clearance settings');

  const report = {
    checkedStones: stones.length,
    stone: { requiredGap: stoneGap, violations: 0, examples: [] },
    hole: { requiredGap: holeGap, violations: 0, examples: [] },
  };
  if (stones.length < 2) return report;

  const maxDiameter = stones.reduce((max, s) => Math.max(max, s.stoneDiameter, s.holeDiameter), 0);
  const cellSize = maxDiameter + Math.max(stoneGap, holeGap);
  if (!Number.isFinite(cellSize) || cellSize <= 0) throw new Error('Invalid clearance settings');
  const cells = new Map();
  const key = (x, y) => `${x},${y}`;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    const x = Math.floor(a.x / cellSize), y = Math.floor(a.y / cellSize);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const j of cells.get(key(x + dx, y + dy)) ?? []) {
        const b = stones[j], dist = Math.hypot(a.x-b.x, a.y-b.y);
        for (const [kind, field, gap] of [['stone','stoneDiameter',stoneGap], ['hole','holeDiameter',holeGap]]) {
          const clearance = dist - (a[field] + b[field]) / 2;
          if (clearance + 1e-9 < gap) {
            const entry = report[kind];
            entry.violations++;
            if (entry.examples.length < maxExamples) entry.examples.push({ firstIndex:j, secondIndex:i, clearance });
          }
        }
      }
    }
    const cell = key(x, y);
    if (!cells.has(cell)) cells.set(cell, []);
    cells.get(cell).push(i);
  }
  return report;
}
