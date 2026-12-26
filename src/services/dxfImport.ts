import parseString from 'dxf/lib/parseString';
import bSpline from 'dxf/lib/util/bSpline';
import type {
  Point2D,
  ShapeAuxMark,
  ShapeComponent,
  ShapeDetailContour,
  ShapeOpenPath,
  ShapePreset,
} from '../types/studio';
import {
  aciColorToHex,
  append,
  apply,
  area,
  bounds,
  ellipse,
  inside,
  multiply,
  normalizeRing,
  pointSegmentDistance,
  ringCrosses,
  type CadPoint,
  type CadRing,
  type Matrix,
} from './cadGeometry';

/**
 * DXF içe aktarıcı — M93hasan/nesting (web/src/import/dxf.ts) modülünden uyarlanmıştır.
 * LINE, ARC, CIRCLE, ELLIPSE, LWPOLYLINE, POLYLINE (bulge destekli),
 * SPLINE (derece 1–3 rasyonel B-spline, periyodik dikiş onarımı), INSERT (blok/dizi),
 * POINT, TEXT ve MTEXT öğelerini destekler; açık çizgileri, iç boşlukları ve detay
 * konturlarını milimetre koordinatlarında korur.
 */

type DxfPoint = { x: number; y: number; z?: number; bulge?: number };
type DxfEntity = {
  type: string;
  handle: string;
  layer?: string;
  x?: number;
  y?: number;
  z?: number;
  start?: DxfPoint;
  end?: DxfPoint;
  vertices?: DxfPoint[];
  closed?: boolean;
  r?: number;
  startAngle?: number;
  endAngle?: number;
  majorX?: number;
  majorY?: number;
  axisRatio?: number;
  block?: string;
  scaleX?: number;
  scaleY?: number;
  rotation?: number;
  rowCount?: number;
  columnCount?: number;
  rowSpacing?: number;
  columnSpacing?: number;
  extrusionZ?: number;
  controlPoints?: DxfPoint[];
  knots?: number[];
  degree?: number;
  weights?: number[];
};
type DxfFile = {
  entities: DxfEntity[];
  blocks: { name: string; x?: number; y?: number; entities: DxfEntity[] }[];
};
type Group = [number, string];
type DxfRecord = { type: string; groups: Group[]; children: DxfRecord[]; id: string; layer: string };
type Contour = {
  ring: CadRing;
  entityId: string;
  curved: boolean;
  layer: string;
  dxfColorNumber?: number;
  sourceEntityCount: number;
};
type Chain = {
  points: CadRing;
  id: string;
  curved: boolean;
  layer: string;
  dxfColorNumber?: number;
};
type OpenMark = {
  points: CadRing;
  id: string;
  curved: boolean;
  layer: string;
  dxfColorNumber?: number;
  sourceEntityCount: number;
};
type RawSplineMeta = {
  degree: number;
  knots: number[];
  controlPoints: CadPoint[];
  weights?: number[];
  flags: number;
  layer?: string;
};
type RawAuxMark =
  | { kind: 'point'; point: CadPoint; layer: string; colorNumber?: number }
  | {
      kind: 'text' | 'mtext';
      point: CadPoint;
      text: string;
      heightMm: number;
      rotationDeg: number;
      layer: string;
      colorNumber?: number;
    };

export interface DxfImportOptions {
  /** $INSUNITS eksik veya belirsiz olduğunda kullanılacak mm/birim ölçeği (varsayılan 1). */
  scale?: number;
  /** Eğri yaklaşım toleransı (mm, varsayılan 0.05). */
  tolerance?: number;
  /** İçe aktarılacak katman adları; boş bırakılırsa tüm katmanlar alınır. */
  layers?: string[];
}

const UNIT_SCALES: Record<number, number> = {
  1: 25.4,
  2: 304.8,
  4: 1,
  5: 10,
  6: 1000,
  7: 1_000_000,
  9: 0.0254,
  10: 914.4,
  13: 0.001,
  14: 100,
  15: 10_000,
};

const SUPPORTED_TYPES = [
  'LINE',
  'ARC',
  'CIRCLE',
  'ELLIPSE',
  'LWPOLYLINE',
  'POLYLINE',
  'SPLINE',
  'INSERT',
  'POINT',
  'TEXT',
  'MTEXT',
];

const value = (r: DxfRecord, code: number) => r.groups.find((g) => g[0] === code)?.[1];

function finite(text: string | undefined, fallback?: number): number {
  if (text === undefined && fallback !== undefined) return fallback;
  if (text === undefined || !text.trim() || !Number.isFinite(Number(text))) {
    throw new Error('Eksik veya geçersiz DXF sayısal değeri.');
  }
  return Number(text);
}

function scan(text: string): { records: DxfRecord[]; units: number; text: string } {
  if (text.startsWith('AutoCAD Binary DXF') || text.includes('\0')) {
    throw new Error('İkili (Binary) DXF desteklenmiyor; ASCII DXF olarak dışa aktarın.');
  }
  const lines = text.replace(/^\uFEFF/, '').trimEnd().split(/\r\n|\n|\r/);
  if (lines.length % 2) {
    throw new Error('ASCII DXF eksiksiz grup kodu/değer çiftleri içermelidir.');
  }
  const groups: Group[] = [];
  for (let i = 0; i < lines.length; i += 2) {
    const code = Number(lines[i].trim());
    if (!lines[i].trim() || !Number.isInteger(code) || code < 0 || code > 1071) {
      throw new Error(`Satır ${i + 1} içinde geçersiz DXF grup kodu.`);
    }
    groups.push([code, lines[i + 1].trim()]);
  }
  if (groups[groups.length - 1]?.[0] !== 0 || groups[groups.length - 1]?.[1] !== 'EOF') {
    throw new Error('DXF dosyasında EOF kaydı eksik.');
  }
  for (let i = groups.length - 1; i >= 0; i--) {
    if (groups[i][0] === 999) groups.splice(i, 1);
  }
  let section = '';
  let units = 0;
  const raw: DxfRecord[] = [];
  for (let i = 0; i < groups.length; i++) {
    const [code, v] = groups[i];
    if (code === 0 && v === 'SECTION') {
      if (groups[i + 1]?.[0] !== 2) throw new Error('Hatalı DXF SECTION başlığı.');
      section = groups[++i][1];
      continue;
    }
    if (code === 0 && v === 'ENDSEC') {
      section = '';
      continue;
    }
    if (section === 'HEADER' && code === 9 && v === '$INSUNITS') {
      units = finite(groups[i + 1]?.[1]);
    }
    if (!['ENTITIES', 'BLOCKS'].includes(section) || code !== 0) continue;
    groups.splice(i + 1, 0, [5, `studio-${raw.length + 1}`]);
    const body: Group[] = [];
    while (groups[i + 1] && groups[i + 1][0] !== 0) {
      const group = groups[++i];
      if (group[0] === 5) group[1] = `studio-${raw.length + 1}`;
      body.push(group);
    }
    const r: DxfRecord = { type: v, groups: body, children: [], id: '', layer: '' };
    r.id = value(r, 5) ?? `${v} ${raw.length + 1}`;
    r.layer = value(r, 8) ?? '0';
    raw.push(r);
    if (raw.length > 10_000) throw new Error('DXF dosyası 10.000 öğe sınırını aşıyor.');
  }
  const records: DxfRecord[] = [];
  for (let i = 0; i < raw.length; i++) {
    const r = raw[i];
    if (r.type === 'POLYLINE') {
      while (raw[i + 1]?.type === 'VERTEX') r.children.push(raw[++i]);
      if (raw[i + 1]?.type !== 'SEQEND') {
        throw new Error(`${r.id}: POLYLINE sonlandırıcı SEQEND kaydı eksik.`);
      }
      r.children.push(raw[++i]);
    } else if (['VERTEX', 'SEQEND'].includes(r.type)) {
      throw new Error(`${r.id}: beklenmeyen ${r.type} kaydı.`);
    }
    records.push(r);
  }
  return { records, units, text: groups.map((g) => g.join('\n')).join('\n') };
}

function guard(r: DxfRecord): void {
  for (const entity of [r, ...r.children]) {
    for (const [code, v] of entity.groups) {
      if (code >= 10 && code <= 59) finite(v);
      if (code >= 60 && code <= 99 && !/^[+-]?\d+$/.test(v)) {
        throw new Error('Geçersiz tamsayı DXF alanı.');
      }
      if (((code >= 30 && code <= 38) || code === 39) && finite(v) !== 0) {
        throw new Error('Sıfırdan farklı Z kotu veya kalınlık desteklenmiyor.');
      }
      if ([210, 220].includes(code) && finite(v) !== 0) {
        throw new Error('XY düzlemi dışındaki ekstrüzyon desteklenmiyor.');
      }
      if (code === 230 && ![1, -1].includes(finite(v))) {
        throw new Error('XY düzlemi dışındaki ekstrüzyon desteklenmiyor.');
      }
    }
    const flags = finite(value(entity, 70), 0);
    if (entity.type === 'POLYLINE' && (flags & ~129) !== 0) {
      throw new Error('Yalnızca standart 2B POLYLINE desteklenir; 3B veya ağ bayrakları hariçtir.');
    }
    if (entity.type === 'VERTEX' && flags !== 0) {
      throw new Error('Yalnızca standart 2B VERTEX kayıtları desteklenir.');
    }
  }
  if (r.type === 'LWPOLYLINE') {
    const count = finite(value(r, 90));
    if (
      !Number.isInteger(count) ||
      count < 2 ||
      count > 5000 ||
      count !== r.groups.filter((g) => g[0] === 10).length
    ) {
      throw new Error('Geçersiz LWPOLYLINE köşe sayısı.');
    }
  }
}

function bulge(from: CadPoint, to: CadPoint, b: number, tolerance: number, output: CadRing): void {
  if (!Number.isFinite(b)) throw new Error('Geçersiz polyline kavis (bulge) değeri.');
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const chord = Math.hypot(dx, dy);
  if (b === 0 || (chord * Math.abs(b)) / 2 <= tolerance) {
    append(output, to);
    return;
  }
  if (chord === 0) throw new Error('Kavisli kenarın başlangıç ve bitiş noktaları çakışıyor.');
  const k = (1 - b * b) / (4 * b);
  const center: CadPoint = [(from[0] + to[0]) / 2 - dy * k, (from[1] + to[1]) / 2 + dx * k];
  const radius = (chord * (1 + b * b)) / (4 * Math.abs(b));
  ellipse(
    center,
    [radius, 0],
    [0, radius],
    Math.atan2(from[1] - center[1], from[0] - center[0]),
    4 * Math.atan(b),
    tolerance,
    output,
  );
  output[output.length - 1] = to;
}

function flattenSpline(entity: DxfEntity, tolerance: number): CadRing {
  const points = entity.controlPoints ?? [];
  const knots = entity.knots ?? [];
  const degree = entity.degree ?? 0;
  if (!Number.isInteger(degree) || degree < 1 || degree > 3 || points.length <= degree || points.length > 5000) {
    throw new Error('SPLINE için derece 1–3 aralığında ve geçerli kontrol noktası sayısı gerekir.');
  }
  const weights = entity.weights ?? points.map(() => 1);
  if (weights.length !== points.length || weights.some((w) => !Number.isFinite(w) || w <= 0)) {
    throw new Error('SPLINE ağırlıkları pozitif ve sonlu olmalıdır.');
  }
  if (
    knots.length !== points.length + degree + 1 ||
    knots.some((v, i) => !Number.isFinite(v) || (i > 0 && v < knots[i - 1]))
  ) {
    throw new Error('Geçersiz SPLINE düğüm vektörü.');
  }
  if (points.some((p) => ![p.x, p.y, p.z ?? 0].every(Number.isFinite) || (p.z ?? 0) !== 0)) {
    throw new Error('Geçersiz veya düzlem dışı SPLINE kontrol noktaları.');
  }
  const low = knots[degree];
  const high = knots[points.length];
  if (!(high > low)) throw new Error('Boş SPLINE parametre aralığı.');
  const spans = [...new Set(knots.slice(degree, points.length + 1))];
  if (spans.slice(1, -1).some((k) => knots.filter((v) => v === k).length > degree)) {
    throw new Error('Süreksiz SPLINE tek bir kontur oluşturamaz.');
  }
  const homogeneous = points.map((p, i) => [p.x * weights[i], p.y * weights[i], weights[i]]);
  const project = (p: number[]): CadPoint => [p[0] / p[2], p[1] / p[2]];
  const output: CadRing = [];
  const subdivide = (control: number[][], budget: number, depth = 0) => {
    if (depth > 32) throw new Error('SPLINE alt bölme derinlik sınırını aştı.');
    const projected = control.map(project);
    if (projected.slice(1, -1).every((p) => pointSegmentDistance(p, projected[0], projected[3]) <= budget)) {
      append(output, projected[3]);
      return;
    }
    const left = [control[0]];
    const right = [control[3]];
    let row = control;
    while (row.length > 1) {
      row = row.slice(1).map((p, i) => p.map((v, j) => (v + row[i][j]) / 2));
      left.push(row[0]);
      right.unshift(row[row.length - 1]);
    }
    subdivide(left, budget, depth + 1);
    subdivide(right, budget, depth + 1);
  };
  for (let i = 1; i < spans.length; i++) {
    const samples = [0, 1 / 3, 2 / 3, 1].map((t) =>
      bSpline(
        Math.max(0, Math.min(1, (spans[i - 1] + t * (spans[i] - spans[i - 1]) - low) / (high - low))),
        degree,
        homogeneous,
        knots,
      ),
    );
    const [p0, a, b, p3] = samples;
    const p1 = p0.map((v, j) => (2 * (27 * a[j] - 8 * v - p3[j]) - (27 * b[j] - v - 8 * p3[j])) / 18);
    const p2 = p0.map((v, j) => (2 * (27 * b[j] - v - 8 * p3[j]) - (27 * a[j] - 8 * v - p3[j])) / 18);
    const control = [p0, p1, p2, p3];
    if (control.some((p) => p.some((v) => !Number.isFinite(v)) || p[2] <= 0)) {
      throw new Error('Geçersiz SPLINE aralığı.');
    }
    const precision =
      (1e-7 * (1 + Math.max(...control.flatMap((p) => project(p).map(Math.abs))))) /
      Math.min(...control.map((p) => p[2]));
    if (precision >= tolerance) {
      throw new Error('İstenen tolerans SPLINE değerlendirme hassasiyetinin altında.');
    }
    if (!output.length) append(output, project(p0));
    subdivide(control, tolerance - precision);
  }
  return output;
}

function joinChains(
  chains: Chain[],
  issues: string[],
): { contours: Contour[]; openMarks: OpenMark[]; gaps: number; adjustment: number } {
  const endpoints = chains.flatMap((c, i) => [
    { p: c.points[0], edge: i, end: 0 },
    { p: c.points[c.points.length - 1], edge: i, end: 1 },
  ]);
  const neighbors = endpoints.map(() => [] as number[]);
  const cells = new Map<string, number[]>();
  const tolerance = 0.01;
  for (let i = 0; i < endpoints.length; i++) {
    const p = endpoints[i].p;
    const x = Math.floor(p[0] / tolerance);
    const y = Math.floor(p[1] / tolerance);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const j of cells.get(`${x + dx},${y + dy}`) ?? []) {
          const q = endpoints[j].p;
          if (Math.hypot(p[0] - q[0], p[1] - q[1]) <= tolerance) {
            neighbors[i].push(j);
            neighbors[j].push(i);
          }
        }
      }
    }
    const key = `${x},${y}`;
    cells.set(key, [...(cells.get(key) ?? []), i]);
  }
  const visited = new Set<number>();
  const contours: Contour[] = [];
  const openMarks: OpenMark[] = [];
  let gaps = 0;
  let adjustment = 0;
  for (let i = 0; i < chains.length; i++) {
    if (visited.has(i)) continue;
    const component = new Set<number>([i]);
    const queue = [i];
    for (let at = 0; at < queue.length; at++) {
      for (const e of [queue[at] * 2, queue[at] * 2 + 1]) {
        for (const neighbor of neighbors[e]) {
          const edge = endpoints[neighbor].edge;
          if (!component.has(edge)) {
            component.add(edge);
            queue.push(edge);
          }
        }
      }
    }
    for (const edge of component) visited.add(edge);
    const componentEnds = [...component].flatMap((edge) => [edge * 2, edge * 2 + 1]);
    const loose = componentEnds.filter((endpoint) => neighbors[endpoint].length === 0);
    const ambiguous = componentEnds.some((endpoint) => neighbors[endpoint].length > 1);
    const simpleOpen = !ambiguous && loose.length === 2 && componentEnds.every((endpoint) => neighbors[endpoint].length <= 1);
    if (simpleOpen) {
      let current = loose[0];
      const points: CadRing = [];
      let curved = false;
      let componentAdjustment = 0;
      const walked = new Set<number>();
      while (true) {
        const edge = endpoints[current].edge;
        if (walked.has(edge)) throw new Error('DXF açık zincir taraması kenarı tekrar ziyaret etti.');
        walked.add(edge);
        const chain = chains[edge];
        const segment = current % 2 ? [...chain.points].reverse() : chain.points;
        if (!points.length) {
          for (const point of segment) append(points, point);
        } else {
          const previous = points[points.length - 1];
          const entry = segment[0];
          const midpoint: CadPoint = [(previous[0] + entry[0]) / 2, (previous[1] + entry[1]) / 2];
          const gap = Math.hypot(previous[0] - entry[0], previous[1] - entry[1]);
          if (gap > 0) {
            gaps++;
            adjustment = Math.max(adjustment, gap / 2);
            componentAdjustment = Math.max(componentAdjustment, gap / 2);
          }
          points[points.length - 1] = midpoint;
          for (const point of segment.slice(1)) append(points, point);
        }
        curved ||= chain.curved;
        const exitIndex = edge * 2 + (current % 2 ? 0 : 1);
        if (neighbors[exitIndex].length === 0) break;
        current = neighbors[exitIndex][0];
      }
      if (walked.size !== component.size) throw new Error('DXF bileşeni tek bir açık zincir oluşturamadı.');
      const componentColors = [
        ...new Set([...component].map((e) => chains[e].dxfColorNumber).filter((v): v is number => v !== undefined)),
      ];
      const componentLayers = [...new Set([...component].map((e) => chains[e].layer))];
      openMarks.push({
        points,
        id: [...component].map((e) => chains[e].id).join(' + '),
        curved: curved || componentAdjustment > 0,
        layer: componentLayers.length === 1 ? componentLayers[0] : '0',
        sourceEntityCount: component.size,
        ...(componentColors.length === 1 ? { dxfColorNumber: componentColors[0] } : {}),
      });
      continue;
    }
    if (componentEnds.some((endpoint) => neighbors[endpoint].length !== 1)) {
      issues.push(
        `${[...component].map((e) => chains[e].id).join(', ')}: 0.01 mm içinde açık uç veya belirsiz birleşim var.`,
      );
      continue;
    }
    let current = i * 2;
    const ring: CadRing = [];
    let curved = false;
    let componentAdjustment = 0;
    const walked = new Set<number>();
    do {
      const edge = endpoints[current].edge;
      if (walked.has(edge)) throw new Error('DXF kapalı zincir taraması kenarı tekrar ziyaret etti.');
      walked.add(edge);
      const chain = chains[edge];
      const points = current % 2 ? [...chain.points].reverse() : chain.points;
      const entryNeighbor = endpoints[neighbors[current][0]].p;
      const entry = points[0];
      const exitIndex = edge * 2 + (current % 2 ? 0 : 1);
      const exit = points[points.length - 1];
      const exitNeighbor = endpoints[neighbors[exitIndex][0]].p;
      const entryPoint: CadPoint = [(entry[0] + entryNeighbor[0]) / 2, (entry[1] + entryNeighbor[1]) / 2];
      const exitPoint: CadPoint = [(exit[0] + exitNeighbor[0]) / 2, (exit[1] + exitNeighbor[1]) / 2];
      const gap = Math.hypot(exit[0] - exitNeighbor[0], exit[1] - exitNeighbor[1]);
      if (gap > 0) {
        gaps++;
        adjustment = Math.max(adjustment, gap / 2);
        componentAdjustment = Math.max(componentAdjustment, gap / 2);
      }
      for (const p of [entryPoint, ...points.slice(1, -1), exitPoint]) append(ring, p);
      curved ||= chain.curved;
      current = neighbors[exitIndex][0];
    } while (current !== i * 2);
    if (walked.size !== component.size) throw new Error('DXF bileşeni tek bir kapalı kontur oluşturamadı.');
    const componentColors = [
      ...new Set([...component].map((e) => chains[e].dxfColorNumber).filter((v): v is number => v !== undefined)),
    ];
    const componentLayers = [...new Set([...component].map((e) => chains[e].layer))];
    contours.push({
      ring,
      entityId: [...component].map((e) => chains[e].id).join(' + '),
      curved: curved || componentAdjustment > 0,
      layer: componentLayers.length === 1 ? componentLayers[0] : '0',
      sourceEntityCount: component.size,
      ...(componentColors.length === 1 ? { dxfColorNumber: componentColors[0] } : {}),
    });
  }
  return { contours, openMarks, gaps, adjustment };
}

function repairTinySplineSelfIntersections(valueRing: CadRing): CadRing | undefined {
  const intersectPt = (a: CadPoint, b: CadPoint, c: CadPoint, d: CadPoint): CadPoint | undefined => {
    const rx = b[0] - a[0];
    const ry = b[1] - a[1];
    const sx = d[0] - c[0];
    const sy = d[1] - c[1];
    const den = rx * sy - ry * sx;
    const scale = Math.max(Math.abs(rx), Math.abs(ry), Math.abs(sx), Math.abs(sy), 1);
    if (Math.abs(den) <= 1e-12 * scale * scale) return;
    const qx = c[0] - a[0];
    const qy = c[1] - a[1];
    const t = (qx * sy - qy * sx) / den;
    const u = (qx * ry - qy * rx) / den;
    const eps = 1e-10;
    if (t <= eps || t >= 1 - eps || u <= eps || u >= 1 - eps) return;
    return [a[0] + t * rx, a[1] + t * ry];
  };
  let ring = valueRing
    .filter((p, i) => i === 0 || p[0] !== valueRing[i - 1][0] || p[1] !== valueRing[i - 1][1])
    .map((p): CadPoint => [p[0], p[1]]);
  if (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) {
    ring.pop();
  }
  for (let pass = 0; pass < 16; pass++) {
    let hit: { i: number; j: number; p: CadPoint } | undefined;
    for (let i = 0; i < ring.length && !hit; i++) {
      for (let j = i + 2; j < ring.length; j++) {
        if (i === 0 && j === ring.length - 1) continue;
        const p = intersectPt(ring[i], ring[(i + 1) % ring.length], ring[j], ring[(j + 1) % ring.length]);
        if (p) {
          hit = { i, j, p };
          break;
        }
      }
    }
    if (!hit) return ring;
    const a: CadRing = [hit.p, ...ring.slice(hit.i + 1, hit.j + 1)];
    const b: CadRing = [hit.p, ...ring.slice(hit.j + 1), ...ring.slice(0, hit.i + 1)];
    const aa = Math.abs(area(a));
    const bb = Math.abs(area(b));
    const small = Math.min(aa, bb);
    const large = Math.max(aa, bb);
    if (!(small <= 1 && small <= large * 1e-4)) return;
    ring = aa >= bb ? a : b;
  }
  return undefined;
}

function polylineLength(points: CadRing): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return total;
}

function roundMm(val: number): number {
  return Number(val.toFixed(6));
}

export function isDxfContent(text: string, fileName = ''): boolean {
  if (/\.dxf$/i.test(fileName)) return true;
  const trimmed = text.replace(/^\uFEFF/, '').trimStart();
  return /^0[ \t]*(?:\r\n|\n|\r)[ \t]*SECTION\b/.test(trimmed) || trimmed.startsWith('AutoCAD Binary DXF');
}

export function importDxfShape(
  text: string,
  fileName = 'yuklenen-sekil.dxf',
  options: DxfImportOptions = {},
): ShapePreset {
  if (!text || !text.trim()) {
    throw new Error('DXF dosyası boş.');
  }
  const toleranceOption = options.tolerance ?? 0.05;
  if (!Number.isFinite(toleranceOption) || toleranceOption <= 0) {
    throw new Error('DXF eğri toleransı pozitif bir sayı olmalıdır.');
  }

  const source = scan(text);
  const { records, units } = source;
  const parsed = parseString(source.text) as DxfFile;
  const knownScale = UNIT_SCALES[units];
  const scale = knownScale ?? (Number.isFinite(options.scale) && (options.scale ?? 0) > 0 ? options.scale! : 1);
  const warnings: string[] = [];
  const issues: string[] = [];
  const unsupported = new Map<string, number>();

  if (!knownScale) {
    warnings.push(
      `DXF $INSUNITS (${units}) eksik veya tanımsız; 1 çizim birimi = ${scale} mm kabul edildi. Ölçüyü kontrol edin.`,
    );
  }

  const byHandle = new Map(records.map((r) => [r.id, r]));
  const blocks = new Map((parsed.blocks ?? []).map((b) => [b.name, b]));
  for (const r of records) {
    if (!SUPPORTED_TYPES.includes(r.type) && !['BLOCK', 'ENDBLK'].includes(r.type)) {
      unsupported.set(r.type, (unsupported.get(r.type) ?? 0) + 1);
    }
  }

  const layers: string[] = [];
  const contours: Contour[] = [];
  const chains: Chain[] = [];
  const auxEntities: RawAuxMark[] = [];
  const sourceSplines = new Map<string, RawSplineMeta>();
  let totalVertices = 0;
  let expanded = 0;

  const visit = (entity: DxfEntity, parent: Matrix, inheritedLayer: string, path: string[]) => {
    if (++expanded > 10_000) throw new Error('DXF dosyası 10.000 genişletilmiş öğe sınırını aşıyor.');
    const r = byHandle.get(entity.handle);
    if (!r || !SUPPORTED_TYPES.includes(entity.type)) return;
    const layer = entity.layer && entity.layer !== '0' ? entity.layer : inheritedLayer;
    if (!layers.includes(layer)) layers.push(layer);
    try {
      guard(r);
      if (entity.type === 'INSERT') {
        if (!entity.block || path.includes(entity.block) || path.length >= 32) {
          throw new Error('Eksik, döngüsel veya aşırı iç içe blok (INSERT) başvurusu.');
        }
        const block = blocks.get(entity.block);
        if (!block) throw new Error(`Eksik blok: ${entity.block}.`);
        const blockRecord = records.find((rec) => rec.type === 'BLOCK' && value(rec, 2) === block.name);
        if (blockRecord) guard(blockRecord);
        const rows = entity.rowCount ?? 1;
        const columns = entity.columnCount ?? 1;
        if (![rows, columns].every((n) => Number.isInteger(n) && n > 0) || rows * columns > 10_000) {
          throw new Error('Geçersiz veya çok büyük INSERT dizisi.');
        }
        const sx = entity.scaleX ?? 1;
        const sy = entity.scaleY ?? 1;
        const angle = ((entity.rotation ?? 0) * Math.PI) / 180;
        const c = Math.cos(angle);
        const sn = Math.sin(angle);
        if (sx === 0 || sy === 0) throw new Error('INSERT ölçeği sıfır olamaz.');
        const reflect: Matrix = [entity.extrusionZ === -1 ? -1 : 1, 0, 0, 1, 0, 0];
        for (let row = 0; row < rows; row++) {
          for (let column = 0; column < columns; column++) {
            const x = column * (entity.columnSpacing ?? 0);
            const y = row * (entity.rowSpacing ?? 0);
            const transform: Matrix = [
              c * sx,
              sn * sx,
              -sn * sy,
              c * sy,
              (entity.x ?? 0) + c * x - sn * y,
              (entity.y ?? 0) + sn * x + c * y,
            ];
            const matrix = multiply(
              parent,
              multiply(reflect, multiply(transform, [1, 0, 0, 1, -(block.x ?? 0), -(block.y ?? 0)])),
            );
            for (const child of block.entities) visit(child, matrix, layer, [...path, block.name]);
          }
        }
        return;
      }

      if (options.layers && options.layers.length > 0 && !options.layers.includes(layer)) return;

      const matrix =
        finite(value(r, 230), 1) === -1 &&
        ['CIRCLE', 'ARC', 'ELLIPSE', 'LWPOLYLINE', 'POLYLINE'].includes(entity.type)
          ? multiply(parent, [-1, 0, 0, 1, 0, 0])
          : parent;
      const tolerance = toleranceOption / Math.hypot(matrix[0], matrix[1], matrix[2], matrix[3]);
      const point = (p: DxfPoint | undefined): CadPoint => {
        if (!p || ![p.x, p.y, p.z ?? 0].every(Number.isFinite) || (p.z && p.z !== 0)) {
          throw new Error('Geçersiz veya düzlem dışı koordinatlar.');
        }
        return [p.x, p.y];
      };

      const rawColor = value(r, 62);
      const dxfColorNumber = rawColor === undefined ? undefined : Math.abs(finite(rawColor));

      if (['POINT', 'TEXT', 'MTEXT'].includes(entity.type)) {
        const at = apply(matrix, [finite(value(r, 10)), finite(value(r, 20))]);
        if (entity.type === 'POINT') {
          auxEntities.push({
            kind: 'point',
            point: at,
            layer,
            ...(dxfColorNumber !== undefined ? { colorNumber: dxfColorNumber } : {}),
          });
        } else {
          const textVal =
            entity.type === 'MTEXT'
              ? r.groups
                  .filter(([code]) => code === 3)
                  .map(([, v]) => v)
                  .join('') + (value(r, 1) ?? '')
              : value(r, 1) ?? '';
          const rawHeight = finite(value(r, 40), 2.5);
          const scaleY = Math.hypot(matrix[2], matrix[3]) || Math.hypot(matrix[0], matrix[1]) || 1;
          const baseRotation = finite(value(r, 50), 0);
          const matrixRotation = (Math.atan2(matrix[1], matrix[0]) * 180) / Math.PI;
          auxEntities.push({
            kind: entity.type === 'MTEXT' ? 'mtext' : 'text',
            point: at,
            text: textVal,
            heightMm: Math.abs(rawHeight * scaleY),
            rotationDeg: baseRotation + matrixRotation,
            layer,
            ...(dxfColorNumber !== undefined ? { colorNumber: dxfColorNumber } : {}),
          });
        }
        return;
      }

      let ring: CadRing;
      let closed = false;
      let curved = false;

      if (entity.type === 'LINE') {
        ring = [point(entity.start), point(entity.end)];
      } else if (entity.type === 'SPLINE') {
        ring = flattenSpline(entity, tolerance);
        curved = true;
        const flags = finite(value(r, 70), 0);
        closed = (flags & 1) !== 0;
        if (
          closed &&
          ring.length > 1 &&
          Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) <=
            Math.max(0.01, tolerance)
        ) {
          ring.pop();
        }
        if (closed) {
          const controlPoints = (entity.controlPoints ?? []).map(point).map((p) => apply(matrix, p));
          sourceSplines.set(r.id, {
            degree: entity.degree ?? 0,
            knots: [...(entity.knots ?? [])],
            controlPoints,
            ...(entity.weights?.length ? { weights: [...entity.weights] } : {}),
            flags,
            layer,
          });
        }
      } else if (['ARC', 'CIRCLE', 'ELLIPSE'].includes(entity.type)) {
        const center = point({ x: entity.x!, y: entity.y! });
        let u: CadPoint;
        let v: CadPoint;
        if (entity.type === 'ELLIPSE') {
          u = [entity.majorX!, entity.majorY!];
          const ratio = entity.axisRatio!;
          if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 1 || !Math.hypot(u[0], u[1])) {
            throw new Error('Geçersiz elips eksenleri.');
          }
          v = [-u[1] * ratio, u[0] * ratio];
        } else {
          const radius = entity.r!;
          if (!Number.isFinite(radius) || radius <= 0) throw new Error('Yay yarıçapı pozitif olmalıdır.');
          u = [radius, 0];
          v = [0, radius];
        }
        const start = entity.type === 'CIRCLE' ? 0 : entity.startAngle!;
        const end = entity.type === 'CIRCLE' ? 2 * Math.PI : entity.endAngle!;
        closed =
          entity.type === 'CIRCLE' ||
          (['ARC', 'ELLIPSE'].includes(entity.type) && Math.abs(end - start) >= 2 * Math.PI - 1e-10);
        const sweep = closed ? 2 * Math.PI : (((end - start) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        if (!Number.isFinite(start) || !Number.isFinite(sweep) || sweep === 0) {
          throw new Error('Eğri için farklı başlangıç ve bitiş açıları gerekir.');
        }
        ring = [
          [
            center[0] + u[0] * Math.cos(start) + v[0] * Math.sin(start),
            center[1] + u[1] * Math.cos(start) + v[1] * Math.sin(start),
          ],
        ];
        ellipse(center, u, v, start, sweep, tolerance, ring);
        curved = true;
        if (closed) ring.pop();
      } else {
        const vertices = entity.vertices ?? [];
        if (vertices.length < 2 || vertices.length > 5000) {
          throw new Error('Polyline 2–5.000 köşe içermelidir.');
        }
        const points = vertices.map(point);
        closed = !!entity.closed;
        ring = [points[0]];
        for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
          const b = vertices[i].bulge ?? 0;
          bulge(points[i], points[(i + 1) % points.length], b, tolerance, ring);
          curved ||= b !== 0;
        }
        if (closed) ring.pop();
        if (r.groups.some(([code, v]) => [40, 41, 43].includes(code) && finite(v) !== 0)) {
          warnings.push(`${r.id}: polyline kalınlığı yoksayıldı; merkez çizgi kullanıldı.`);
        }
      }

      ring = ring.map((p) => apply(matrix, p));
      if (ring.some((p) => !p.every((v) => Number.isFinite(v) && Math.abs(v) <= 100_000))) {
        throw new Error('Koordinatlar 100.000 mm sınırını aşıyor.');
      }
      totalVertices += ring.length;
      if (totalVertices > 100_000) throw new Error('DXF dosyası 100.000 köşe sınırını aşıyor.');
      if (closed) {
        contours.push({ ring, entityId: r.id, curved, layer, dxfColorNumber, sourceEntityCount: 1 });
      } else {
        chains.push({ points: ring, id: r.id, curved, layer, dxfColorNumber });
      }
    } catch (error) {
      if (expanded > 10_000 || totalVertices > 100_000) throw error;
      issues.push(`${r.id} (${layer}): ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  for (const entity of parsed.entities ?? []) {
    visit(entity, [scale, 0, 0, scale, 0, 0], '0', []);
  }
  layers.sort();

  const joined = joinChains(chains, issues);
  contours.push(...joined.contours);
  if (joined.gaps) {
    warnings.push(
      `0.01 mm içinde ${joined.gaps} açık uç birleştirildi (en büyük kayma ${joined.adjustment.toFixed(4)} mm).`,
    );
  }

  const valid: Contour[] = [];
  const degeneratePeriodicSplines: Contour[] = [];
  let repairedPeriodicSplines = 0;
  for (const c of contours) {
    try {
      valid.push({ ...c, ring: normalizeRing(c.ring) });
      continue;
    } catch (error) {
      const sourceSpline = sourceSplines.get(c.entityId);
      if (sourceSpline && (sourceSpline.flags & 1) !== 0 && (sourceSpline.flags & 2) !== 0) {
        const repaired = repairTinySplineSelfIntersections(c.ring);
        if (repaired) {
          try {
            valid.push({ ...c, ring: normalizeRing(repaired) });
            repairedPeriodicSplines++;
            continue;
          } catch {
            // Küçük sıfır alanlı spline olarak dene
          }
        }
        const box = bounds(c.ring);
        const size = Math.max(box[2] - box[0], box[3] - box[1]);
        if (c.ring.length >= 2 && size <= 10 && Math.abs(area(c.ring)) <= 1e-3) {
          degeneratePeriodicSplines.push(c);
          continue;
        }
      }
      issues.push(`${c.entityId}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (repairedPeriodicSplines) {
    warnings.push(`${repairedPeriodicSplines} kapalı periyodik SPLINE içindeki mikroskobik CAD döngüsü temizlendi.`);
  }

  // Bağlı kontur grupları (M93hasan/nesting/web/src/import/dxf.ts mantığı):
  // İç içe konturlar ve farklı renkte benzer boyutlu üst üste detaylar tek grupta toplanır.
  const connected = (a: Contour, b: Contour) => {
    const contains = inside(a.ring[0], b.ring) || inside(b.ring[0], a.ring);
    if (contains) return true;
    const differentExplicitColors =
      a.dxfColorNumber !== undefined && b.dxfColorNumber !== undefined && a.dxfColorNumber !== b.dxfColorNumber;
    if (!differentExplicitColors || !ringCrosses(a.ring, b.ring)) return false;
    const ab = bounds(a.ring);
    const bb = bounds(b.ring);
    const aw = ab[2] - ab[0];
    const ah = ab[3] - ab[1];
    const bw = bb[2] - bb[0];
    const bh = bb[3] - bb[1];
    const widthRatio = Math.max(aw, bw) / Math.max(1e-9, Math.min(aw, bw));
    const heightRatio = Math.max(ah, bh) / Math.max(1e-9, Math.min(ah, bh));
    return widthRatio <= 1.15 && heightRatio <= 1.15;
  };

  const seenContours = new Set<number>();
  const groups: Contour[][] = [];
  for (let i = 0; i < valid.length; i++) {
    if (seenContours.has(i)) continue;
    const indices = [i];
    const component: Contour[] = [];
    seenContours.add(i);
    for (let at = 0; at < indices.length; at++) {
      const current = indices[at];
      component.push(valid[current]);
      for (let j = 0; j < valid.length; j++) {
        if (!seenContours.has(j) && connected(valid[current], valid[j])) {
          seenContours.add(j);
          indices.push(j);
        }
      }
    }
    groups.push(component);
  }

  const rawComponents: { outer: Contour; holes: Contour[]; details: Contour[] }[] = groups.map((group) => {
    const ranked = [...group].sort((a, b) => Math.abs(area(b.ring)) - Math.abs(area(a.ring)));
    const outer = ranked[0];
    const holes: Contour[] = [];
    const details: Contour[] = [];
    for (const contour of ranked.slice(1)) {
      const containers = ranked
        .filter(
          (candidate) =>
            candidate !== contour &&
            Math.abs(area(candidate.ring)) > Math.abs(area(contour.ring)) &&
            inside(contour.ring[0], candidate.ring) &&
            !ringCrosses(contour.ring, candidate.ring),
        )
        .sort((a, b) => Math.abs(area(a.ring)) - Math.abs(area(b.ring)));
      if (containers[0] === outer) holes.push(contour);
      else details.push(contour);
    }
    return { outer, holes, details };
  });

  rawComponents.sort((a, b) => Math.abs(area(b.outer.ring)) - Math.abs(area(a.outer.ring)));

  const rawDetailContours: Contour[] = rawComponents.flatMap((c) => c.details);
  const rawOpenPaths: { points: CadRing; layer: string; colorNumber?: number }[] = [
    ...joined.openMarks.map((mark) => ({
      points: mark.points,
      layer: mark.layer,
      colorNumber: mark.dxfColorNumber,
    })),
    ...degeneratePeriodicSplines.map((splineContour) => {
      const pts =
        splineContour.ring.length > 1 &&
        splineContour.ring[0][0] === splineContour.ring[splineContour.ring.length - 1][0] &&
        splineContour.ring[0][1] === splineContour.ring[splineContour.ring.length - 1][1]
          ? splineContour.ring
          : [...splineContour.ring, splineContour.ring[0]];
      return {
        points: pts,
        layer: splineContour.layer,
        colorNumber: splineContour.dxfColorNumber,
      };
    }),
  ];

  if (degeneratePeriodicSplines.length > 0) {
    warnings.push(
      `${degeneratePeriodicSplines.length} küçük kapalı periyodik SPLINE detay çizgisi olarak korundu.`,
    );
  }
  if (rawComponents.length > 0 && joined.openMarks.length > 0) {
    warnings.push(`${joined.openMarks.length} açık DXF çizgisi detay/çizgi katmanı olarak korundu.`);
  }
  for (const [type, count] of unsupported) {
    warnings.push(`${count} adet desteklenmeyen ${type} öğesi atlandı.`);
  }

  if (rawComponents.length === 0 && rawOpenPaths.length === 0) {
    const reason = issues[0] ? ` (${issues[0]})` : '';
    throw new Error(`DXF içinde desteklenen kapalı kontur veya çizgi bulunamadı.${reason}`);
  }

  // Tüm geometrinin küresel sınırlayıcı kutusu (CAD Y-yukarı -> Stüdyo Y-aşağı dönüşümü)
  const allPoints: CadPoint[] = [
    ...rawComponents.flatMap((c) => [...c.outer.ring, ...c.holes.flatMap((h) => h.ring)]),
    ...rawDetailContours.flatMap((d) => d.ring),
    ...rawOpenPaths.flatMap((p) => p.points),
    ...auxEntities.map((m) => m.point),
  ];
  const [minX, minY, maxX, maxY] = bounds(allPoints);
  const widthMm = roundMm(maxX - minX);
  const heightMm = roundMm(maxY - minY);

  const toStudioPoint = ([x, y]: CadPoint): Point2D => ({
    x: roundMm(x - minX),
    y: roundMm(maxY - y),
  });
  const toStudioRing = (ring: CadRing): Point2D[] => ring.map(toStudioPoint);

  const auxMarks: ShapeAuxMark[] = auxEntities.map((mark) =>
    mark.kind === 'point'
      ? {
          kind: 'point',
          point: toStudioPoint(mark.point),
          layer: mark.layer,
          colorNumber: mark.colorNumber,
        }
      : {
          kind: mark.kind,
          point: toStudioPoint(mark.point),
          text: mark.text,
          heightMm: roundMm(mark.heightMm),
          rotationDeg: roundMm(mark.rotationDeg),
          layer: mark.layer,
          colorNumber: mark.colorNumber,
        },
  );

  const baseName = fileName.replace(/\.dxf$/i, '').trim() || 'Yüklenen DXF';
  const combinedWarning = warnings.length > 0 ? warnings.join(' ') : undefined;

  if (rawComponents.length > 0) {
    const primary = rawComponents[0];
    const outer = toStudioRing(primary.outer.ring);
    const holes = primary.holes.map((h) => toStudioRing(h.ring));
    const extraComponents: ShapeComponent[] = rawComponents.slice(1).map((c) => ({
      outer: toStudioRing(c.outer.ring),
      holes: c.holes.map((h) => toStudioRing(h.ring)),
      layer: c.outer.layer,
      colorNumber: c.outer.dxfColorNumber,
    }));
    const detailContours: ShapeDetailContour[] = rawDetailContours.map((d) => ({
      points: toStudioRing(d.ring),
      layer: d.layer,
      colorNumber: d.dxfColorNumber,
      strokeHex: aciColorToHex(d.dxfColorNumber, '#0f766e'),
    }));
    const openPaths: ShapeOpenPath[] = rawOpenPaths.map((p) => ({
      points: toStudioRing(p.points),
      layer: p.layer,
      colorNumber: p.colorNumber,
      strokeHex: aciColorToHex(p.colorNumber, '#b45309'),
    }));

    const hasHoles = holes.length > 0 || extraComponents.some((c) => c.holes.length > 0);
    const descParts: string[] = [];
    if (rawComponents.length > 1) descParts.push(`${rawComponents.length} parça`);
    if (hasHoles) descParts.push('iç boşluklu');
    if (detailContours.length > 0) descParts.push(`${detailContours.length} detay`);
    if (openPaths.length > 0) descParts.push(`${openPaths.length} açık çizgi`);

    return {
      id: 'custom-svg',
      name: baseName,
      description: descParts.length > 0 ? `DXF (${descParts.join(' · ')})` : 'Yüklenen DXF şekli',
      sourceFormat: 'dxf',
      hasHoles,
      isOpen: false,
      importWarning: combinedWarning,
      importWarnings: warnings.length > 0 ? warnings : undefined,
      importIssues: issues.length > 0 ? issues : undefined,
      layers,
      unitlessDxf: knownScale === undefined,
      outer,
      holes,
      extraComponents: extraComponents.length > 0 ? extraComponents : undefined,
      detailContours: detailContours.length > 0 ? detailContours : undefined,
      openPaths: openPaths.length > 0 ? openPaths : undefined,
      auxMarks: auxMarks.length > 0 ? auxMarks : undefined,
      widthMm,
      heightMm,
    };
  }

  // Yalnızca açık çizgi/eğri içeren DXF (Çizgi Takibi modu)
  const sortedOpen = [...rawOpenPaths].sort((a, b) => polylineLength(b.points) - polylineLength(a.points));
  const primaryOpen = sortedOpen[0];
  const extraOpen: ShapeOpenPath[] = sortedOpen.slice(1).map((p) => ({
    points: toStudioRing(p.points),
    layer: p.layer,
    colorNumber: p.colorNumber,
    strokeHex: aciColorToHex(p.colorNumber, '#b45309'),
  }));

  return {
    id: 'custom-svg',
    name: baseName,
    description:
      sortedOpen.length > 1
        ? `Yüklenen açık DXF (${sortedOpen.length} çizgi)`
        : 'Yüklenen açık DXF çizgisi',
    sourceFormat: 'dxf',
    hasHoles: false,
    isOpen: true,
    importWarning: combinedWarning,
    importWarnings: warnings.length > 0 ? warnings : undefined,
    importIssues: issues.length > 0 ? issues : undefined,
    layers,
    unitlessDxf: knownScale === undefined,
    outer: toStudioRing(primaryOpen.points),
    holes: [],
    openPaths: extraOpen.length > 0 ? extraOpen : undefined,
    auxMarks: auxMarks.length > 0 ? auxMarks : undefined,
    widthMm,
    heightMm,
  };
}
