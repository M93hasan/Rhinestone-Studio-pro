import { orient2d } from 'robust-predicates';

/**
 * CAD geometri, eğri düzleştirme ve topoloji yardımcıları.
 * M93hasan/nesting (geometry/flatten.ts, geometry/normalize.ts, geometry/validate.ts)
 * modüllerinden uyarlanmıştır.
 */

export type CadPoint = [number, number];
export type CadRing = CadPoint[];
export type Matrix = [number, number, number, number, number, number];

export const CAD_LIMITS = {
  verticesPerPart: 5000,
  verticesTotal: 100_000,
  extent: 100_000,
} as const;

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

export const apply = (m: Matrix, p: CadPoint): CadPoint => [
  m[0] * p[0] + m[2] * p[1] + m[4],
  m[1] * p[0] + m[3] * p[1] + m[5],
];

export const multiply = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

export function pointSegmentDistance(p: CadPoint, a: CadPoint, b: CadPoint): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = dx * dx + dy * dy;
  const t = d === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / d));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

export function append(ring: CadRing, p: CadPoint): void {
  if (ring.length >= CAD_LIMITS.verticesPerPart + 1) {
    throw new Error('Eğri yaklaşımı 5.000 köşe sınırını aştı. Daha kaba bir tolerans seçin.');
  }
  if (!p.every(Number.isFinite)) {
    throw new Error('Eğri geçersiz koordinat üretti.');
  }
  ring.push(p);
}

export function bezier(points: CadPoint[], tolerance: number, output: CadRing, depth = 0): void {
  if (depth > 32) {
    throw new Error('Bezier alt bölme derinlik sınırını aştı.');
  }
  if (
    points
      .slice(1, -1)
      .every((p) => pointSegmentDistance(p, points[0], points[points.length - 1]) <= tolerance)
  ) {
    append(output, points[points.length - 1]);
    return;
  }
  const left: CadPoint[] = [points[0]];
  const right: CadPoint[] = [points[points.length - 1]];
  let row = points;
  while (row.length > 1) {
    row = row.slice(1).map((p, i): CadPoint => [(p[0] + row[i][0]) / 2, (p[1] + row[i][1]) / 2]);
    left.push(row[0]);
    right.unshift(row[row.length - 1]);
  }
  bezier(left, tolerance, output, depth + 1);
  bezier(right, tolerance, output, depth + 1);
}

export function ellipse(
  center: CadPoint,
  u: CadPoint,
  v: CadPoint,
  start: number,
  sweep: number,
  tolerance: number,
  output: CadRing,
): void {
  // f(t) = c + u cos(t) + v sin(t) için ||f''|| <= ||[u v]||_F.
  // Afin ölçekleme sonrası doğrusal yaklaşım hatası M * dt^2 / 8 ile sınırlıdır.
  const curvatureBound = Math.hypot(u[0], u[1], v[0], v[1]);
  const segments = Math.max(1, Math.ceil(Math.abs(sweep) * Math.sqrt(curvatureBound / (8 * tolerance))));
  if (!Number.isFinite(segments) || output.length + segments > CAD_LIMITS.verticesPerPart + 1) {
    throw new Error('Yay yaklaşımı 5.000 köşe sınırını aştı. Daha kaba bir tolerans seçin.');
  }
  for (let i = 1; i <= segments; i++) {
    const t = start + (sweep * i) / segments;
    append(output, [
      center[0] + u[0] * Math.cos(t) + v[0] * Math.sin(t),
      center[1] + u[1] * Math.cos(t) + v[1] * Math.sin(t),
    ]);
  }
}

export const area = (ring: CadRing): number =>
  ring.reduce((sum, p, i) => {
    const q = ring[(i + 1) % ring.length];
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0) / 2;

export const bounds = (ring: CadRing): [number, number, number, number] =>
  ring.reduce<[number, number, number, number]>(
    (b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])],
    [Infinity, Infinity, -Infinity, -Infinity],
  );

export const same = (a: CadPoint, b: CadPoint): boolean => a[0] === b[0] && a[1] === b[1];

const orient = (a: CadPoint, b: CadPoint, c: CadPoint): number => orient2d(a[0], a[1], b[0], b[1], c[0], c[1]);

const onSegment = (a: CadPoint, b: CadPoint, p: CadPoint): boolean =>
  orient(a, b, p) === 0 &&
  p[0] >= Math.min(a[0], b[0]) &&
  p[0] <= Math.max(a[0], b[0]) &&
  p[1] >= Math.min(a[1], b[1]) &&
  p[1] <= Math.max(a[1], b[1]);

export function intersects(a: CadPoint, b: CadPoint, c: CadPoint, d: CadPoint): boolean {
  if (
    Math.max(a[0], b[0]) < Math.min(c[0], d[0]) ||
    Math.max(c[0], d[0]) < Math.min(a[0], b[0]) ||
    Math.max(a[1], b[1]) < Math.min(c[1], d[1]) ||
    Math.max(c[1], d[1]) < Math.min(a[1], b[1])
  ) {
    return false;
  }
  const x = orient(a, b, c);
  const y = orient(a, b, d);
  const z = orient(c, d, a);
  const w = orient(c, d, b);
  return (
    (Math.sign(x) !== Math.sign(y) && x !== 0 && y !== 0 && Math.sign(z) !== Math.sign(w) && z !== 0 && w !== 0) ||
    onSegment(a, b, c) ||
    onSegment(a, b, d) ||
    onSegment(c, d, a) ||
    onSegment(c, d, b)
  );
}

export function inside(p: CadPoint, ring: CadRing): boolean {
  let result = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (onSegment(a, b, p)) return false;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) {
      result = !result;
    }
  }
  return result;
}

export function ringCrosses(a: CadRing, b: CadRing): boolean {
  const aa = bounds(a);
  const bb = bounds(b);
  if (aa[2] < bb[0] || bb[2] < aa[0] || aa[3] < bb[1] || bb[3] < aa[1]) return false;
  return a.some((p, i) => b.some((q, j) => intersects(p, a[(i + 1) % a.length], q, b[(j + 1) % b.length])));
}

export function normalizeRing(value: unknown): CadRing {
  if (!Array.isArray(value) || value.length > CAD_LIMITS.verticesPerPart + 1) {
    throw new Error('Kontur 5.000 köşe sınırını aşıyor veya geçersiz dizi.');
  }
  const ring: CadRing = [];
  for (const p of value) {
    if (
      !Array.isArray(p) ||
      p.length !== 2 ||
      !p.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= CAD_LIMITS.extent)
    ) {
      throw new Error('Koordinatlar sonlu ve 100.000 mm sınırı içinde olmalıdır.');
    }
    if (!ring.length || !same(ring[ring.length - 1], p as CadPoint)) {
      ring.push(p as CadPoint);
    }
  }
  if (ring.length && same(ring[0], ring[ring.length - 1])) ring.pop();
  if (ring.length < 3 || Math.abs(area(ring)) <= 1e-10) {
    throw new Error('Kontur en az üç köşeye ve sıfırdan büyük alana sahip olmalıdır.');
  }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[(i + ring.length - 1) % ring.length];
    const b = ring[i];
    const c = ring[(i + 1) % ring.length];
    if (orient(a, b, c) === 0 && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0) {
      throw new Error('Kontur komşu kenar üzerinde kendi üstüne dönüyor.');
    }
  }
  for (let i = 0; i < ring.length; i++) {
    for (let j = i + 1; j < ring.length; j++) {
      if (j === i + 1 || (i === 0 && j === ring.length - 1)) continue;
      if (intersects(ring[i], ring[(i + 1) % ring.length], ring[j], ring[(j + 1) % ring.length])) {
        throw new Error('Kontur kendi kendini kesiyor veya kenar tekrarlıyor.');
      }
    }
  }
  return area(ring) < 0 ? ring.reverse() : ring;
}

const ACI_PALETTE: Record<number, string> = {
  1: '#dc2626', // red
  2: '#ca8a04', // yellow/amber
  3: '#16a34a', // green
  4: '#0891b2', // cyan
  5: '#2563eb', // blue
  6: '#c026d3', // magenta
  7: '#334155', // white/black on light background
  8: '#64748b', // dark gray
  9: '#94a3b8', // light gray
};

export function aciColorToHex(colorNumber?: number, fallback?: string): string | undefined {
  if (colorNumber === undefined || colorNumber === 0 || colorNumber === 256) return fallback;
  return ACI_PALETTE[colorNumber] ?? fallback;
}
