import type {
  PlacedStone,
  PlacementResult,
  PlacementSettings,
  Point2D,
  ShapePreset,
  StoneSizeSpec,
} from '../types/studio';

/**
 * GEÇİCİ ARAYÜZ ÖNİZLEME ÜRETİCİSİ (MOCK)
 * Bu dosya yalnızca arayüz geliştirme ve görsel doğrulama için örnek veri üretir.
 * Gerçek yerleşim kuralları ve geometri motoru Codex tarafından `engine/` altında geliştirilmektedir.
 */

function pointInRing(p: Point2D, ring: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    const intersect =
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y || 1e-9) + a.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distanceToRing(p: Point2D, ring: Point2D[]): number {
  let min = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
    const dist = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
    if (dist < min) min = dist;
  }
  return min;
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function generateMockPreview(
  shape: ShapePreset,
  selectedSizes: StoneSizeSpec[],
  settings: PlacementSettings,
): PlacementResult {
  const start = performance.now();

  if (selectedSizes.length === 0) {
    throw new Error('Önizleme için en az bir taş boyu seçilmelidir.');
  }

  const getBasisDiameter = (size: StoneSizeSpec) =>
    settings.gapBasis === 'stone' ? size.stoneDiameter : size.holeDiameter;

  const sortedSizes = [...selectedSizes].sort(
    (a, b) => getBasisDiameter(b) - getBasisDiameter(a),
  );

  const xs = shape.outer.map((p) => p.x);
  const ys = shape.outer.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const rand = createRng(settings.seed);
  const sampleStep = Math.max(1.2, settings.step);
  const candidates: Point2D[] = [];

  for (let y = minY; y <= maxY; y += sampleStep) {
    for (let x = minX; x <= maxX; x += sampleStep) {
      const jitterX = (rand() - 0.5) * sampleStep * 0.65;
      const jitterY = (rand() - 0.5) * sampleStep * 0.65;
      const pt = { x: Number((x + jitterX).toFixed(2)), y: Number((y + jitterY).toFixed(2)) };
      if (!pointInRing(pt, shape.outer)) continue;
      if (shape.holes.some((h) => pointInRing(pt, h))) continue;
      candidates.push(pt);
    }
  }

  // Deterministik karışık örnekleme sırası
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const placed: PlacedStone[] = [];
  const countsBySize: Record<string, number> = Object.fromEntries(
    sortedSizes.map((s) => [s.id, 0]),
  );

  const rings = [shape.outer, ...shape.holes];

  for (const size of sortedSizes) {
    const d = getBasisDiameter(size);
    const radius = d / 2;

    for (const pt of candidates) {
      const minBoundary = Math.min(...rings.map((ring) => distanceToRing(pt, ring)));
      if (minBoundary < radius + settings.edgeGap) continue;

      let overlaps = false;
      for (const existing of placed) {
        const existingD =
          settings.gapBasis === 'stone' ? existing.stoneDiameter : existing.holeDiameter;
        const required = radius + existingD / 2 + settings.gap;
        if (Math.hypot(pt.x - existing.x, pt.y - existing.y) < required) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      placed.push({
        id: `${size.id}-${placed.length + 1}`,
        x: pt.x,
        y: pt.y,
        sizeId: size.id,
        ssCode: size.ssCode,
        stoneDiameter: size.stoneDiameter,
        holeDiameter: size.holeDiameter,
        colorHex: size.colorHex,
      });
      countsBySize[size.id] += 1;
    }
  }

  const elapsedMs = Math.max(1, Math.round(performance.now() - start));

  return {
    stones: placed,
    countsBySize,
    totalStones: placed.length,
    elapsedMs,
    isMockPreview: true,
    warningMessage:
      settings.gapBasis === 'stone'
        ? 'Mesafe kontrolü taş çapına göredir; lazer delik çapları için çakışma güvencesi vermez.'
        : 'Mesafe kontrolü delik çapına göredir; gerçek taş çapları için çakışma güvencesi vermez.',
  };
}
