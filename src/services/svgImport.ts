import type { Point2D, ShapePreset } from '../types/studio';

type Matrix = [number, number, number, number, number, number];

interface RawSubpath {
  points: Point2D[];
  closed: boolean;
}

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function mulMatrix(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function applyMatrix(m: Matrix, p: Point2D): Point2D {
  return {
    x: m[0] * p.x + m[2] * p.y + m[4],
    y: m[1] * p.x + m[3] * p.y + m[5],
  };
}

function parseTransform(attr: string | null): Matrix {
  if (!attr) return IDENTITY;
  let result = IDENTITY;
  const regex = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(attr)) !== null) {
    const fn = match[1];
    const nums = match[2]
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (nums.some((n) => !Number.isFinite(n))) continue;
    let m: Matrix = IDENTITY;
    if (fn === 'matrix' && nums.length >= 6) {
      m = [nums[0], nums[1], nums[2], nums[3], nums[4], nums[5]];
    } else if (fn === 'translate') {
      m = [1, 0, 0, 1, nums[0] ?? 0, nums[1] ?? 0];
    } else if (fn === 'scale') {
      const sx = nums[0] ?? 1;
      const sy = nums[1] ?? sx;
      m = [sx, 0, 0, sy, 0, 0];
    } else if (fn === 'rotate') {
      const deg = nums[0] ?? 0;
      const rad = (deg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      if (nums.length >= 3) {
        const cx = nums[1];
        const cy = nums[2];
        m = mulMatrix([1, 0, 0, 1, cx, cy], mulMatrix([cos, sin, -sin, cos, 0, 0], [1, 0, 0, 1, -cx, -cy]));
      } else {
        m = [cos, sin, -sin, cos, 0, 0];
      }
    } else if (fn === 'skewX') {
      m = [1, 0, Math.tan(((nums[0] ?? 0) * Math.PI) / 180), 1, 0, 0];
    } else if (fn === 'skewY') {
      m = [1, Math.tan(((nums[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0];
    }
    result = mulMatrix(result, m);
  }
  return result;
}

function parseLengthWithUnit(raw: string | null): { value: number; unit: string } | null {
  if (!raw) return null;
  const m = raw.trim().match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*(mm|cm|in|pt|pc|px)?$/i);
  if (!m) return null;
  const value = Number(m[1]);
  if (!Number.isFinite(value) || value <= 0) return null;
  return { value, unit: (m[2] ?? '').toLowerCase() };
}

function toMm(parsed: { value: number; unit: string }): number | null {
  switch (parsed.unit) {
    case 'mm':
      return parsed.value;
    case 'cm':
      return parsed.value * 10;
    case 'in':
      return parsed.value * 25.4;
    case 'pt':
      return (parsed.value * 25.4) / 72;
    case 'pc':
      return (parsed.value * 25.4) / 6;
    default:
      return null;
  }
}

function sampleCubic(p0: Point2D, p1: Point2D, p2: Point2D, p3: Point2D, steps = 12): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    pts.push({
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    });
  }
  return pts;
}

function sampleQuad(p0: Point2D, p1: Point2D, p2: Point2D, steps = 10): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    pts.push({
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    });
  }
  return pts;
}

function sampleArc(
  p0: Point2D,
  rxIn: number,
  ryIn: number,
  xAxisRotationDeg: number,
  largeArc: boolean,
  sweep: boolean,
  p1: Point2D,
): Point2D[] {
  if (Math.hypot(p1.x - p0.x, p1.y - p0.y) < 1e-9) return [];
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx < 1e-9 || ry < 1e-9) return [p1];

  const phi = (xAxisRotationDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const dx2 = (p0.x - p1.x) / 2;
  const dy2 = (p0.y - p1.y) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x1p2 = x1p * x1p;
  const y1p2 = y1p * y1p;
  const lambda = x1p2 / rx2 + y1p2 / ry2;
  if (lambda > 1) {
    const scale = Math.sqrt(lambda);
    rx *= scale;
    ry *= scale;
  }

  const rxSq = rx * rx;
  const rySq = ry * ry;
  const num = Math.max(0, rxSq * rySq - rxSq * y1p2 - rySq * x1p2);
  const den = rxSq * y1p2 + rySq * x1p2;
  const factor = den > 0 ? Math.sqrt(num / den) * (largeArc === sweep ? -1 : 1) : 0;
  const cxp = (factor * rx * y1p) / ry;
  const cyp = (-factor * ry * x1p) / rx;

  const cx = cosPhi * cxp - sinPhi * cyp + (p0.x + p1.x) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (p0.y + p1.y) / 2;

  const vecAngle = (ux: number, uy: number, vx: number, vy: number) => {
    const dot = ux * vx + uy * vy;
    const len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    const ratio = len > 0 ? Math.max(-1, Math.min(1, dot / len)) : 1;
    const sign = ux * vy - uy * vx < 0 ? -1 : 1;
    return sign * Math.acos(ratio);
  };

  const theta1 = vecAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = vecAngle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!sweep && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweep && dTheta < 0) dTheta += Math.PI * 2;

  const segments = Math.max(6, Math.ceil((Math.abs(dTheta) / (Math.PI * 2)) * 36));
  const pts: Point2D[] = [];
  for (let i = 1; i <= segments; i++) {
    const a = theta1 + (dTheta * i) / segments;
    const ex = rx * Math.cos(a);
    const ey = ry * Math.sin(a);
    pts.push({
      x: cosPhi * ex - sinPhi * ey + cx,
      y: sinPhi * ex + cosPhi * ey + cy,
    });
  }
  return pts;
}

function parseSvgPathData(d: string): RawSubpath[] {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];

  const subpaths: RawSubpath[] = [];
  let current: RawSubpath | null = null;
  let currPt: Point2D = { x: 0, y: 0 };
  let startPt: Point2D = { x: 0, y: 0 };
  let lastCubicCtrl: Point2D | null = null;
  let lastQuadCtrl: Point2D | null = null;
  let i = 0;
  let cmd = '';

  const nextNum = () => {
    const val = Number(tokens[i++]);
    if (!Number.isFinite(val)) throw new Error('SVG yol verisi okunamadı.');
    return val;
  };
  const nextFlag = () => {
    const token = tokens[i++];
    if (token === '0' || token === '1') return token === '1';
    throw new Error('SVG yay bayrağı okunamadı.');
  };
  const isCmd = (tok: string | undefined) => Boolean(tok && /^[a-zA-Z]$/.test(tok));

  const pushSubpath = () => {
    if (current && current.points.length > 0) {
      subpaths.push(current);
    }
    current = null;
  };

  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i++];
      if (cmd === 'Z' || cmd === 'z') {
        if (current) {
          current.closed = true;
          currPt = { ...startPt };
          pushSubpath();
        }
        lastCubicCtrl = null;
        lastQuadCtrl = null;
        continue;
      }
    } else if (!cmd) {
      break;
    }

    const rel = cmd === cmd.toLowerCase();
    const upper = cmd.toUpperCase();

    if (upper === 'M') {
      const x = nextNum() + (rel ? currPt.x : 0);
      const y = nextNum() + (rel ? currPt.y : 0);
      pushSubpath();
      currPt = { x, y };
      startPt = { x, y };
      current = { points: [{ x, y }], closed: false };
      cmd = rel ? 'l' : 'L';
      lastCubicCtrl = null;
      lastQuadCtrl = null;
    } else if (upper === 'L') {
      const x = nextNum() + (rel ? currPt.x : 0);
      const y = nextNum() + (rel ? currPt.y : 0);
      currPt = { x, y };
      if (!current) current = { points: [{ ...startPt }], closed: false };
      current.points.push({ x, y });
      lastCubicCtrl = null;
      lastQuadCtrl = null;
    } else if (upper === 'H') {
      const x = nextNum() + (rel ? currPt.x : 0);
      currPt = { x, y: currPt.y };
      if (!current) current = { points: [{ ...startPt }], closed: false };
      current.points.push({ ...currPt });
      lastCubicCtrl = null;
      lastQuadCtrl = null;
    } else if (upper === 'V') {
      const y = nextNum() + (rel ? currPt.y : 0);
      currPt = { x: currPt.x, y };
      if (!current) current = { points: [{ ...startPt }], closed: false };
      current.points.push({ ...currPt });
      lastCubicCtrl = null;
      lastQuadCtrl = null;
    } else if (upper === 'C') {
      const c1 = { x: nextNum() + (rel ? currPt.x : 0), y: nextNum() + (rel ? currPt.y : 0) };
      const c2 = { x: nextNum() + (rel ? currPt.x : 0), y: nextNum() + (rel ? currPt.y : 0) };
      const end = { x: nextNum() + (rel ? currPt.x : 0), y: nextNum() + (rel ? currPt.y : 0) };
      if (!current) current = { points: [{ ...currPt }], closed: false };
      current.points.push(...sampleCubic(currPt, c1, c2, end));
      currPt = end;
      lastCubicCtrl = c2;
      lastQuadCtrl = null;
    } else if (upper === 'S') {
      const c1: Point2D = lastCubicCtrl
        ? { x: 2 * currPt.x - lastCubicCtrl.x, y: 2 * currPt.y - lastCubicCtrl.y }
        : { ...currPt };
      const c2 = { x: nextNum() + (rel ? currPt.x : 0), y: nextNum() + (rel ? currPt.y : 0) };
      const end = { x: nextNum() + (rel ? currPt.x : 0), y: nextNum() + (rel ? currPt.y : 0) };
      if (!current) current = { points: [{ ...currPt }], closed: false };
      current.points.push(...sampleCubic(currPt, c1, c2, end));
      currPt = end;
      lastCubicCtrl = c2;
      lastQuadCtrl = null;
    } else if (upper === 'Q') {
      const c1 = { x: nextNum() + (rel ? currPt.x : 0), y: nextNum() + (rel ? currPt.y : 0) };
      const end = { x: nextNum() + (rel ? currPt.x : 0), y: nextNum() + (rel ? currPt.y : 0) };
      if (!current) current = { points: [{ ...currPt }], closed: false };
      current.points.push(...sampleQuad(currPt, c1, end));
      currPt = end;
      lastQuadCtrl = c1;
      lastCubicCtrl = null;
    } else if (upper === 'T') {
      const c1: Point2D = lastQuadCtrl
        ? { x: 2 * currPt.x - lastQuadCtrl.x, y: 2 * currPt.y - lastQuadCtrl.y }
        : { ...currPt };
      const end = { x: nextNum() + (rel ? currPt.x : 0), y: nextNum() + (rel ? currPt.y : 0) };
      if (!current) current = { points: [{ ...currPt }], closed: false };
      current.points.push(...sampleQuad(currPt, c1, end));
      currPt = end;
      lastQuadCtrl = c1;
      lastCubicCtrl = null;
    } else if (upper === 'A') {
      const rx = nextNum();
      const ry = nextNum();
      const rot = nextNum();
      const largeArc = nextFlag();
      const sweep = nextFlag();
      const end = { x: nextNum() + (rel ? currPt.x : 0), y: nextNum() + (rel ? currPt.y : 0) };
      if (!current) current = { points: [{ ...currPt }], closed: false };
      current.points.push(...sampleArc(currPt, rx, ry, rot, largeArc, sweep, end));
      currPt = end;
      lastCubicCtrl = null;
      lastQuadCtrl = null;
    } else {
      break;
    }
  }
  pushSubpath();
  return subpaths;
}

function parsePointsAttr(raw: string | null): Point2D[] {
  if (!raw) return [];
  const nums = raw
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  const pts: Point2D[] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    if (Number.isFinite(nums[i]) && Number.isFinite(nums[i + 1])) {
      pts.push({ x: nums[i], y: nums[i + 1] });
    }
  }
  return pts;
}

function sampleEllipse(cx: number, cy: number, rx: number, ry: number, segments = 48): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  return pts;
}

function cleanRing(points: Point2D[], closed: boolean): Point2D[] {
  const cleaned: Point2D[] = [];
  for (const p of points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-4) {
      cleaned.push(p);
    }
  }
  if (closed && cleaned.length > 2) {
    const first = cleaned[0];
    const last = cleaned[cleaned.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) <= 1e-4) {
      cleaned.pop();
    }
  }
  return cleaned;
}

function signedArea(ring: Point2D[]): number {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

function pointInRing(pt: Point2D, ring: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y || 1e-9) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function downsampleRing(points: Point2D[], maxPoints: number): Point2D[] {
  if (points.length <= maxPoints) return points;
  const step = points.length / maxPoints;
  const reduced: Point2D[] = [];
  for (let i = 0; i < maxPoints; i++) {
    reduced.push(points[Math.floor(i * step)]);
  }
  return reduced;
}

function collectSubpaths(el: Element, parentMatrix: Matrix, out: RawSubpath[]) {
  const tag = el.tagName.toLowerCase();
  if (['defs', 'clippath', 'mask', 'pattern', 'symbol', 'title', 'desc'].includes(tag)) return;

  const matrix = mulMatrix(parentMatrix, parseTransform(el.getAttribute('transform')));

  if (tag === 'path') {
    const d = el.getAttribute('d');
    if (d) {
      for (const sp of parseSvgPathData(d)) {
        out.push({
          closed: sp.closed,
          points: sp.points.map((p) => applyMatrix(matrix, p)),
        });
      }
    }
  } else if (tag === 'polygon') {
    const pts = parsePointsAttr(el.getAttribute('points'));
    if (pts.length >= 3) {
      out.push({ closed: true, points: pts.map((p) => applyMatrix(matrix, p)) });
    }
  } else if (tag === 'polyline') {
    const pts = parsePointsAttr(el.getAttribute('points'));
    if (pts.length >= 2) {
      out.push({ closed: false, points: pts.map((p) => applyMatrix(matrix, p)) });
    }
  } else if (tag === 'rect') {
    const x = Number(el.getAttribute('x') ?? 0);
    const y = Number(el.getAttribute('y') ?? 0);
    const w = Number(el.getAttribute('width') ?? 0);
    const h = Number(el.getAttribute('height') ?? 0);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      const pts = [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
      out.push({ closed: true, points: pts.map((p) => applyMatrix(matrix, p)) });
    }
  } else if (tag === 'circle') {
    const cx = Number(el.getAttribute('cx') ?? 0);
    const cy = Number(el.getAttribute('cy') ?? 0);
    const r = Number(el.getAttribute('r') ?? 0);
    if (Number.isFinite(r) && r > 0) {
      out.push({ closed: true, points: sampleEllipse(cx, cy, r, r).map((p) => applyMatrix(matrix, p)) });
    }
  } else if (tag === 'ellipse') {
    const cx = Number(el.getAttribute('cx') ?? 0);
    const cy = Number(el.getAttribute('cy') ?? 0);
    const rx = Number(el.getAttribute('rx') ?? 0);
    const ry = Number(el.getAttribute('ry') ?? 0);
    if (Number.isFinite(rx) && Number.isFinite(ry) && rx > 0 && ry > 0) {
      out.push({ closed: true, points: sampleEllipse(cx, cy, rx, ry).map((p) => applyMatrix(matrix, p)) });
    }
  }

  for (const child of Array.from(el.children)) {
    collectSubpaths(child, matrix, out);
  }
}

export function scaleShapePreset(shape: ShapePreset, targetWidthMm: number): ShapePreset {
  if (!Number.isFinite(targetWidthMm) || targetWidthMm <= 0) {
    throw new Error('Hedef genişlik sıfırdan büyük olmalıdır.');
  }
  const allPts = [shape.outer, ...shape.holes].flat();
  const xs = allPts.map((p) => p.x);
  const ys = allPts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const currentW = maxX - minX;
  if (currentW <= 1e-6) return shape;

  const scale = targetWidthMm / currentW;
  const mapRing = (ring: Point2D[]) =>
    ring.map((p) => ({
      x: Number(((p.x - minX) * scale).toFixed(3)),
      y: Number(((p.y - minY) * scale).toFixed(3)),
    }));

  const outer = mapRing(shape.outer);
  const holes = shape.holes.map(mapRing);
  const newHeight = Number(((maxY - minY) * scale).toFixed(1));
  return {
    ...shape,
    outer,
    holes,
    widthMm: Number(targetWidthMm.toFixed(1)),
    heightMm: Math.max(0.1, newHeight),
  };
}

export function importSvgShape(svgText: string, fileName = 'yuklenen-sekil.svg'): ShapePreset {
  if (!svgText || !svgText.trim()) {
    throw new Error('SVG dosyası boş.');
  }

  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const parserError = doc.querySelector('parsererror');
  const svgEl = doc.documentElement;
  if (parserError || !svgEl || svgEl.tagName.toLowerCase() !== 'svg') {
    throw new Error('Geçerli bir SVG dosyası okunamadı.');
  }

  const rawSubpaths: RawSubpath[] = [];
  collectSubpaths(svgEl, IDENTITY, rawSubpaths);
  if (rawSubpaths.length === 0) {
    throw new Error('SVG içinde desteklenen çizim öğesi (path, polygon, polyline, rect, circle) bulunamadı.');
  }

  const closedRings: Point2D[][] = [];
  const openPaths: Point2D[][] = [];

  for (const sp of rawSubpaths) {
    const cleaned = cleanRing(sp.points, sp.closed);
    const endsMatch =
      cleaned.length >= 3 &&
      Math.hypot(cleaned[0].x - cleaned[cleaned.length - 1].x, cleaned[0].y - cleaned[cleaned.length - 1].y) <= 1e-3;
    const treatClosed = sp.closed || endsMatch;
    if (treatClosed) {
      const ring = endsMatch && !sp.closed ? cleaned.slice(0, -1) : cleaned;
      if (ring.length >= 3 && Math.abs(signedArea(ring)) > 1e-6) {
        closedRings.push(ring);
      }
    } else if (cleaned.length >= 2) {
      openPaths.push(cleaned);
    }
  }

  let outer: Point2D[];
  let holes: Point2D[][] = [];
  let isOpen = false;

  if (closedRings.length > 0) {
    const sorted = [...closedRings].sort((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)));
    outer = sorted[0];
    holes = sorted.slice(1).filter((ring) => ring.some((pt) => pointInRing(pt, outer)));
  } else if (openPaths.length > 0) {
    isOpen = true;
    const pathLen = (pts: Point2D[]) =>
      pts.slice(1).reduce((acc, p, idx) => acc + Math.hypot(p.x - pts[idx].x, p.y - pts[idx].y), 0);
    openPaths.sort((a, b) => pathLen(b) - pathLen(a));
    outer = openPaths[0];
  } else {
    throw new Error('SVG içindeki çizim çok küçük veya geçersiz.');
  }

  const totalBudget = 1200;
  const ringCount = 1 + holes.length;
  const perRingBudget = Math.max(24, Math.floor(totalBudget / ringCount));
  outer = downsampleRing(outer, perRingBudget);
  holes = holes.map((h) => downsampleRing(h, perRingBudget));

  const allPts = [outer, ...holes].flat();
  const minX = Math.min(...allPts.map((p) => p.x));
  const maxX = Math.max(...allPts.map((p) => p.x));
  const minY = Math.min(...allPts.map((p) => p.y));
  const maxY = Math.max(...allPts.map((p) => p.y));
  const rawW = Math.max(1e-6, maxX - minX);
  const rawH = maxY - minY;

  // Fiziksel mm/cm/in birimi varsa koru; birimsizse 80 mm genişliğe ölçekle
  const widthAttr = parseLengthWithUnit(svgEl.getAttribute('width'));
  const viewBoxParts = (svgEl.getAttribute('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const hasValidViewBox = viewBoxParts.length === 4 && viewBoxParts.every(Number.isFinite) && viewBoxParts[2] > 0;
  const physicalW = widthAttr ? toMm(widthAttr) : null;

  let targetWidthMm = 80;
  if (physicalW && hasValidViewBox) {
    targetWidthMm = (rawW / viewBoxParts[2]) * physicalW;
  } else if (physicalW) {
    targetWidthMm = physicalW;
  }

  const baseName = fileName.replace(/\.svg$/i, '').trim() || 'Yüklenen Şekil';
  const baseShape: ShapePreset = {
    id: 'custom-svg',
    name: baseName,
    description: isOpen ? 'Yüklenen açık SVG çizgisi' : holes.length > 0 ? 'Yüklenen iç boşluklu SVG' : 'Yüklenen SVG şekli',
    hasHoles: holes.length > 0,
    isOpen,
    outer,
    holes,
    widthMm: Number(rawW.toFixed(1)),
    heightMm: Number(rawH.toFixed(1)),
  };

  return scaleShapePreset(baseShape, Math.max(10, Math.min(300, Number(targetWidthMm.toFixed(1)))));
}
