import type {
  Point2D,
  ShapeAuxMark,
  ShapeComponent,
  ShapeDetailContour,
  ShapeOpenPath,
  ShapePreset,
} from '../types/studio';
import {
  apply,
  area,
  bezier,
  ellipse,
  IDENTITY,
  inside,
  multiply,
  ringCrosses,
  type CadPoint,
  type CadRing,
  type Matrix,
} from './cadGeometry';

/**
 * SVG içe aktarıcı — M93hasan/nesting (web/src/import/svg.ts, geometry/flatten.ts,
 * geometry/normalize.ts) güvenlik kuralları, adaptif eğri düzleştirme, çoklu açık çizgi,
 * detay konturları, <style>, <use>/<symbol>, yuvarlatılmış <rect> ve iç içe <svg>
 * desteğiyle güçlendirilmiştir.
 */

interface PaintStyle {
  fill: string;
  stroke: string;
  fillRule: 'evenodd' | 'nonzero';
  display: string;
  visibility: string;
  opacity: number;
  fillOpacity: number;
  strokeOpacity: number;
}

interface RawSubpath {
  points: Point2D[];
  closed: boolean;
  owner?: Element;
  fillRule: 'evenodd' | 'nonzero';
  strokeOnly: boolean;
  strokeHex?: string;
}

type CssRuleMap = Map<string, Record<string, string>>;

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
        m = multiply([1, 0, 0, 1, cx, cy], multiply([cos, sin, -sin, cos, 0, 0], [1, 0, 0, 1, -cx, -cy]));
      } else {
        m = [cos, sin, -sin, cos, 0, 0];
      }
    } else if (fn === 'skewX') {
      m = [1, 0, Math.tan(((nums[0] ?? 0) * Math.PI) / 180), 1, 0, 0];
    } else if (fn === 'skewY') {
      m = [1, Math.tan(((nums[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0];
    }
    result = multiply(result, m);
  }
  return result;
}

function parseStyleDecl(raw: string | null): Record<string, string> {
  const map: Record<string, string> = {};
  if (!raw) return map;
  for (const entry of raw.split(';')) {
    const idx = entry.indexOf(':');
    if (idx === -1) continue;
    const key = entry.slice(0, idx).trim().toLowerCase();
    const val = entry.slice(idx + 1).trim();
    if (key && val) map[key] = val;
  }
  return map;
}

function parseInlineStyleSheets(svgEl: Element): CssRuleMap {
  const rules: CssRuleMap = new Map();
  for (const styleEl of Array.from(svgEl.querySelectorAll('style'))) {
    const css = (styleEl.textContent ?? '').replace(/\/\*[\s\S]*?\*\//g, '');
    const regex = /([^{}]+)\{([^{}]*)\}/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(css)) !== null) {
      const selectors = match[1].split(',').map((s) => s.trim()).filter(Boolean);
      const decls = parseStyleDecl(match[2]);
      for (const selector of selectors) {
        const prev = rules.get(selector) ?? {};
        rules.set(selector, { ...prev, ...decls });
      }
    }
  }
  return rules;
}

function resolveElementDeclarations(el: Element, cssRules: CssRuleMap): Record<string, string> {
  const merged: Record<string, string> = {};
  const tag = el.tagName.toLowerCase();
  const tagRule = cssRules.get(tag);
  if (tagRule) Object.assign(merged, tagRule);

  const classAttr = el.getAttribute('class');
  if (classAttr) {
    for (const cls of classAttr.trim().split(/\s+/)) {
      const clsRule = cssRules.get(`.${cls}`);
      if (clsRule) Object.assign(merged, clsRule);
      const tagClsRule = cssRules.get(`${tag}.${cls}`);
      if (tagClsRule) Object.assign(merged, tagClsRule);
    }
  }

  const id = el.getAttribute('id');
  if (id) {
    const idRule = cssRules.get(`#${id}`);
    if (idRule) Object.assign(merged, idRule);
  }

  // Sunum öznitelikleri CSS inline style'dan düşük önceliklidir
  const presentationAttrs = [
    'fill',
    'stroke',
    'fill-rule',
    'display',
    'visibility',
    'opacity',
    'fill-opacity',
    'stroke-opacity',
    'clip-path',
    'mask',
    'filter',
  ];
  for (const name of presentationAttrs) {
    const val = el.getAttribute(name);
    if (val !== null) merged[name] = val.trim();
  }

  const inlineStyle = parseStyleDecl(el.getAttribute('style'));
  Object.assign(merged, inlineStyle);
  return merged;
}

function resolvePaintStyle(inherited: PaintStyle, decls: Record<string, string>): PaintStyle {
  const num = (val: string | undefined, fallback: number) => {
    if (val === undefined) return fallback;
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const fillRule = decls['fill-rule'] === 'evenodd' ? 'evenodd' : decls['fill-rule'] === 'nonzero' ? 'nonzero' : inherited.fillRule;
  return {
    fill: decls.fill ?? inherited.fill,
    stroke: decls.stroke ?? inherited.stroke,
    fillRule,
    display: decls.display ?? 'inline',
    visibility: decls.visibility ?? inherited.visibility,
    opacity: num(decls.opacity, 1) * inherited.opacity,
    fillOpacity: num(decls['fill-opacity'], inherited.fillOpacity),
    strokeOpacity: num(decls['stroke-opacity'], inherited.strokeOpacity),
  };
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
    case 'px':
      return (parsed.value * 25.4) / 96;
    default:
      return null;
  }
}

function toPoint2D(p: CadPoint): Point2D {
  return { x: p[0], y: p[1] };
}

function toCadRing(pts: Point2D[]): CadRing {
  return pts.map((p): CadPoint => [p.x, p.y]);
}

function flattenCubic(p0: Point2D, p1: Point2D, p2: Point2D, p3: Point2D, tolerance: number): Point2D[] {
  const out: CadRing = [];
  bezier(
    [
      [p0.x, p0.y],
      [p1.x, p1.y],
      [p2.x, p2.y],
      [p3.x, p3.y],
    ],
    tolerance,
    out,
  );
  return out.map(toPoint2D);
}

function flattenQuad(p0: Point2D, p1: Point2D, p2: Point2D, tolerance: number): Point2D[] {
  const out: CadRing = [];
  bezier(
    [
      [p0.x, p0.y],
      [p1.x, p1.y],
      [p2.x, p2.y],
    ],
    tolerance,
    out,
  );
  return out.map(toPoint2D);
}

function flattenArc(
  p0: Point2D,
  rxIn: number,
  ryIn: number,
  xAxisRotationDeg: number,
  largeArc: boolean,
  sweep: boolean,
  p1: Point2D,
  tolerance: number,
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

  const out: CadRing = [];
  const u: CadPoint = [cosPhi * rx, sinPhi * rx];
  const v: CadPoint = [-sinPhi * ry, cosPhi * ry];
  ellipse([cx, cy], u, v, theta1, dTheta, tolerance, out);
  if (out.length > 0) out[out.length - 1] = [p1.x, p1.y];
  return out.map(toPoint2D);
}

function parseSvgPathData(d: string, tolerance: number): { points: Point2D[]; closed: boolean }[] {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];

  const subpaths: { points: Point2D[]; closed: boolean }[] = [];
  let current: { points: Point2D[]; closed: boolean } | null = null;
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
      current.points.push(...flattenCubic(currPt, c1, c2, end, tolerance));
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
      current.points.push(...flattenCubic(currPt, c1, c2, end, tolerance));
      currPt = end;
      lastCubicCtrl = c2;
      lastQuadCtrl = null;
    } else if (upper === 'Q') {
      const c1 = { x: nextNum() + (rel ? currPt.x : 0), y: nextNum() + (rel ? currPt.y : 0) };
      const end = { x: nextNum() + (rel ? currPt.x : 0), y: nextNum() + (rel ? currPt.y : 0) };
      if (!current) current = { points: [{ ...currPt }], closed: false };
      current.points.push(...flattenQuad(currPt, c1, end, tolerance));
      currPt = end;
      lastQuadCtrl = c1;
      lastCubicCtrl = null;
    } else if (upper === 'T') {
      const c1: Point2D = lastQuadCtrl
        ? { x: 2 * currPt.x - lastQuadCtrl.x, y: 2 * currPt.y - lastQuadCtrl.y }
        : { ...currPt };
      const end = { x: nextNum() + (rel ? currPt.x : 0), y: nextNum() + (rel ? currPt.y : 0) };
      if (!current) current = { points: [{ ...currPt }], closed: false };
      current.points.push(...flattenQuad(currPt, c1, end, tolerance));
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
      current.points.push(...flattenArc(currPt, rx, ry, rot, largeArc, sweep, end, tolerance));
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

function flattenEllipseRing(cx: number, cy: number, rx: number, ry: number, tolerance: number): Point2D[] {
  const ring: CadRing = [[cx + rx, cy]];
  ellipse([cx, cy], [rx, 0], [0, ry], 0, Math.PI * 2, tolerance, ring);
  ring.pop();
  return ring.map(toPoint2D);
}

function flattenRoundedRect(
  x: number,
  y: number,
  w: number,
  h: number,
  rxIn: number,
  ryIn: number,
  tolerance: number,
): Point2D[] {
  const rx = Math.min(rxIn > 0 ? rxIn : ryIn, w / 2);
  const ry = Math.min(ryIn > 0 ? ryIn : rxIn, h / 2);
  if (rx <= 1e-6 || ry <= 1e-6) {
    return [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
  }
  const out: CadRing = [[x + rx, y]];
  out.push([x + w - rx, y]);
  ellipse([x + w - rx, y + ry], [rx, 0], [0, ry], -Math.PI / 2, Math.PI / 2, tolerance, out);
  out.push([x + w, y + h - ry]);
  ellipse([x + w - rx, y + h - ry], [rx, 0], [0, ry], 0, Math.PI / 2, tolerance, out);
  out.push([x + rx, y + h]);
  ellipse([x + rx, y + h - ry], [rx, 0], [0, ry], Math.PI / 2, Math.PI / 2, tolerance, out);
  out.push([x, y + ry]);
  ellipse([x + rx, y + ry], [rx, 0], [0, ry], Math.PI, Math.PI / 2, tolerance, out);
  return out.map(toPoint2D);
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
  return area(toCadRing(ring));
}

function pointInRing(pt: Point2D, ring: Point2D[]): boolean {
  return inside([pt.x, pt.y], toCadRing(ring));
}

function boundariesTouch(a: Point2D[], b: Point2D[]): boolean {
  return ringCrosses(toCadRing(a), toCadRing(b));
}

function polylineLength(pts: Point2D[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  return len;
}

function viewBoxMatrix(
  el: Element,
  fallbackW?: number,
  fallbackH?: number,
  offsetX = 0,
  offsetY = 0,
): Matrix {
  const vb = (el.getAttribute('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const wAttr = Number(el.getAttribute('width') ?? fallbackW ?? 0);
  const hAttr = Number(el.getAttribute('height') ?? fallbackH ?? 0);
  if (vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0 && wAttr > 0 && hAttr > 0) {
    const aspect = el.getAttribute('preserveAspectRatio')?.trim() ?? 'xMidYMid meet';
    let sx = wAttr / vb[2];
    let sy = hAttr / vb[3];
    if (!/^none(?:\s|$)/i.test(aspect)) {
      const s = /\bslice\b/i.test(aspect) ? Math.max(sx, sy) : Math.min(sx, sy);
      sx = s;
      sy = s;
    }
    return [sx, 0, 0, sy, offsetX - vb[0] * sx, offsetY - vb[1] * sy];
  }
  return [1, 0, 0, 1, offsetX, offsetY];
}

function normalizeStrokeColor(stroke: string): string | undefined {
  const s = stroke.trim().toLowerCase();
  if (!s || s === 'none' || s === 'transparent') return undefined;
  return stroke.trim();
}

export function scaleShapePreset(shape: ShapePreset, targetWidthMm: number): ShapePreset {
  if (!Number.isFinite(targetWidthMm) || targetWidthMm <= 0) {
    throw new Error('Hedef genişlik sıfırdan büyük olmalıdır.');
  }
  const allPts: Point2D[] = [
    ...shape.outer,
    ...shape.holes.flat(),
    ...(shape.extraComponents ?? []).flatMap((c) => [...c.outer, ...c.holes.flat()]),
    ...(shape.detailContours ?? []).flatMap((d) => d.points),
    ...(shape.openPaths ?? []).flatMap((p) => p.points),
    ...(shape.auxMarks ?? []).map((m) => m.point),
  ];
  const xs = allPts.map((p) => p.x);
  const ys = allPts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const currentW = maxX - minX;
  if (currentW <= 1e-6) return shape;

  const scale = targetWidthMm / currentW;
  const mapPoint = (p: Point2D): Point2D => ({
    x: Number(((p.x - minX) * scale).toFixed(6)),
    y: Number(((p.y - minY) * scale).toFixed(6)),
  });
  const mapRing = (ring: Point2D[]) => ring.map(mapPoint);

  const outer = mapRing(shape.outer);
  const holes = shape.holes.map(mapRing);
  const extraComponents = shape.extraComponents?.map((c) => ({
    ...c,
    outer: mapRing(c.outer),
    holes: c.holes.map(mapRing),
  }));
  const detailContours = shape.detailContours?.map((d) => ({
    ...d,
    points: mapRing(d.points),
  }));
  const openPaths = shape.openPaths?.map((p) => ({
    ...p,
    points: mapRing(p.points),
  }));
  const auxMarks: ShapeAuxMark[] | undefined = shape.auxMarks?.map((m) =>
    m.kind === 'point'
      ? { ...m, point: mapPoint(m.point) }
      : { ...m, point: mapPoint(m.point), heightMm: Number((m.heightMm * scale).toFixed(6)) },
  );
  const newHeight = Number(((maxY - minY) * scale).toFixed(6));

  return {
    ...shape,
    outer,
    holes,
    extraComponents,
    detailContours,
    openPaths,
    auxMarks,
    widthMm: Number(targetWidthMm.toFixed(6)),
    heightMm: newHeight,
  };
}

export function importSvgShape(svgText: string, fileName = 'yuklenen-sekil.svg'): ShapePreset {
  if (!svgText || !svgText.trim()) {
    throw new Error('SVG dosyası boş.');
  }
  // Some drawing programs add a standard SVG doctype. Remove only simple
  // declarations before parsing; never load a DTD or expand declared entities.
  const quoted = `(?:"[^"<>\\[\\]]*"|'[^'<>\\[\\]]*')`;
  const simpleSvgDoctype = new RegExp(`<!DOCTYPE\\s+svg(?:\\s+(?:PUBLIC\\s+${quoted}\\s+${quoted}|SYSTEM\\s+${quoted}))?\\s*>`, 'gi');
  const cleanSvg = svgText.replace(simpleSvgDoctype, '');
  if (/<!DOCTYPE|<!ENTITY/i.test(cleanSvg)) {
    throw new Error('SVG içindeki özel DOCTYPE veya ENTITY tanımları güvenlik nedeniyle desteklenmiyor.');
  }
  if (/<\?xml-stylesheet\b/i.test(svgText)) {
    throw new Error('Harici SVG stil sayfaları (xml-stylesheet) desteklenmiyor; stilleri SVG içine gömün.');
  }

  const doc = new DOMParser().parseFromString(cleanSvg, 'image/svg+xml');
  const parserError = doc.querySelector('parsererror');
  const svgEl = doc.documentElement;
  if (parserError || !svgEl || svgEl.tagName.toLowerCase() !== 'svg') {
    throw new Error('Geçerli bir SVG dosyası okunamadı.');
  }

  const warnings: string[] = [];
  const ids = new Map<string, Element>();
  let nodeCount = 0;

  // M93hasan/nesting SVG güvenlik ve yapı doğrulaması
  const inspectTree = (node: Element, depth: number) => {
    if (++nodeCount > 10_000 || depth > 64) {
      throw new Error('SVG 10.000 öğe veya 64 derinlik sınırını aşıyor.');
    }
    const tag = (node.localName ?? node.tagName).toLowerCase();
    if (['script', 'foreignobject', 'animate', 'animatetransform', 'set'].includes(tag)) {
      throw new Error(`SVG içinde güvenlik nedeniyle ${tag} öğesi desteklenmiyor.`);
    }
    for (const attr of Array.from(node.attributes)) {
      if (attr.name === 'xml:base') {
        throw new Error('SVG xml:base başvuruları desteklenmiyor; yalnızca yerel başvurular kullanın.');
      }
      if (/^on/i.test(attr.name)) {
        throw new Error(`SVG içinde yasaklı olay işleyici (${attr.name}) bulundu.`);
      }
      if ((attr.name === 'href' || attr.name === 'xlink:href') && !attr.value.trim().startsWith('#')) {
        throw new Error(`SVG içinde harici başvuru (${attr.value}) desteklenmiyor.`);
      }
    }
    const id = node.getAttribute('id');
    if (id) {
      if (ids.has(id)) throw new Error(`SVG içinde yinelenen kimlik (id="${id}") bulundu.`);
      ids.set(id, node);
    }
    for (const child of Array.from(node.children)) {
      inspectTree(child, depth + 1);
    }
  };
  inspectTree(svgEl, 0);

  const cssRules = parseInlineStyleSheets(svgEl);

  // Kök SVG fiziksel ölçü hesaplaması (tolerans ölçeği için önce hesaplanır)
  const widthAttr = parseLengthWithUnit(svgEl.getAttribute('width'));
  const heightAttr = parseLengthWithUnit(svgEl.getAttribute('height'));
  const viewBoxParts = (svgEl.getAttribute('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const hasValidViewBox =
    viewBoxParts.length === 4 &&
    viewBoxParts.every(Number.isFinite) &&
    viewBoxParts[2] > 0 &&
    viewBoxParts[3] > 0;
  if (svgEl.hasAttribute('viewBox') && !hasValidViewBox) {
    throw new Error('SVG viewBox ölçüsü geçersiz.');
  }
  const physicalW = widthAttr ? toMm(widthAttr) : null;
  const physicalH = heightAttr ? toMm(heightAttr) : null;
  const aspect = svgEl.getAttribute('preserveAspectRatio')?.trim() ?? 'xMidYMid meet';
  if (/\bslice\b/i.test(aspect)) {
    throw new Error('SVG slice kırpması henüz desteklenmiyor.');
  }
  const estimatedScale =
    hasValidViewBox && (physicalW || physicalH)
      ? Math.min(
          physicalW ? physicalW / viewBoxParts[2] : Infinity,
          physicalH ? physicalH / viewBoxParts[3] : Infinity,
        )
      : !hasValidViewBox && (physicalW || physicalH)
        ? 25.4 / 96
        : 1;
  const baseToleranceMm = 0.05;

  const rawSubpaths: RawSubpath[] = [];
  let totalVertices = 0;
  let hasCurvedGeometry = false;
  const defaultStyle: PaintStyle = {
    fill: '#000000',
    stroke: 'none',
    fillRule: 'nonzero',
    display: 'inline',
    visibility: 'visible',
    opacity: 1,
    fillOpacity: 1,
    strokeOpacity: 1,
  };

  const collect = (
    el: Element,
    parentMatrix: Matrix,
    inheritedStyle: PaintStyle,
    useStack: string[],
    isRoot = false,
  ) => {
    const tag = (el.localName ?? el.tagName).toLowerCase();
    if (
      ['defs', 'clippath', 'mask', 'pattern', 'symbol', 'title', 'desc', 'metadata', 'style'].includes(tag) &&
      !isRoot
    ) {
      return;
    }
    if (
      el.getAttribute('data-sparrow-decoration') === 'true' ||
      el.getAttribute('data-serula-decoration') === 'true'
    ) {
      return;
    }

    const decls = resolveElementDeclarations(el, cssRules);
    const style = resolvePaintStyle(inheritedStyle, decls);
    if (style.display === 'none' || style.opacity <= 0) return;

    if (decls['clip-path'] || decls.mask || decls.filter) {
      throw new Error(
        'Kırpma (clip-path), maske veya filtre içeren SVG henüz desteklenmiyor; önce basit çizgilere dönüştürün.',
      );
    }

    if (tag === 'text' || tag === 'image') {
      warnings.push(`${el.getAttribute('id') ?? tag}: ${tag} öğesi vektör çizimi olmadığı için atlandı.`);
      return;
    }

    const localTransform = multiply(
      parseTransform(el.getAttribute('transform')),
      parseTransform(decls.transform ?? null),
    );
    let matrix = multiply(parentMatrix, localTransform);

    if (tag === 'svg' && !isRoot) {
      const nx = Number(el.getAttribute('x') ?? 0);
      const ny = Number(el.getAttribute('y') ?? 0);
      matrix = multiply(matrix, viewBoxMatrix(el, undefined, undefined, nx, ny));
    }

    if (tag === 'use') {
      const href = (el.getAttribute('href') ?? el.getAttribute('xlink:href') ?? '').trim();
      if (!href.startsWith('#')) return;
      const targetId = href.slice(1);
      if (useStack.includes(targetId) || useStack.length >= 32) {
        throw new Error(`Döngüsel veya aşırı iç içe <use href="#${targetId}"> başvurusu.`);
      }
      const target = ids.get(targetId);
      if (!target) return;
      const ux = Number(el.getAttribute('x') ?? 0);
      const uy = Number(el.getAttribute('y') ?? 0);
      const useMatrix = multiply(matrix, [1, 0, 0, 1, Number.isFinite(ux) ? ux : 0, Number.isFinite(uy) ? uy : 0]);
      const targetTag = (target.localName ?? target.tagName).toLowerCase();
      if (targetTag === 'symbol') {
        const uw = Number(el.getAttribute('width') ?? 0);
        const uh = Number(el.getAttribute('height') ?? 0);
        const symMatrix = multiply(useMatrix, viewBoxMatrix(target, uw > 0 ? uw : undefined, uh > 0 ? uh : undefined));
        for (const child of Array.from(target.children)) {
          collect(child, symMatrix, style, [...useStack, targetId]);
        }
      } else {
        collect(target, useMatrix, style, [...useStack, targetId]);
      }
      return;
    }

    const isDrawable = ['path', 'polygon', 'polyline', 'line', 'rect', 'circle', 'ellipse'].includes(tag);
    if (isDrawable) {
      if (style.visibility === 'hidden' || style.visibility === 'collapse') return;
      const filled = style.fill.toLowerCase() !== 'none' && style.fill.toLowerCase() !== 'transparent' && style.fillOpacity > 0;
      const stroked =
        style.stroke.toLowerCase() !== 'none' && style.stroke.toLowerCase() !== 'transparent' && style.strokeOpacity > 0;
      const explicitFillNone = style.fill.toLowerCase() === 'none' || style.fillOpacity <= 0;
      const isLineLike = tag === 'line' || tag === 'polyline';
      // Görünmez tuval çerçevelerini (fill:none ve stroke:none) Illustrator uyumluluğu için atla
      if (!filled && !stroked) {
        if (isLineLike) {
          // <line> veya <polyline> özniteliksiz çizilmiş olabilir; yine de kabul et
        } else {
          return;
        }
      }

      const matrixScale = Math.max(1e-6, Math.hypot(matrix[0], matrix[1], matrix[2], matrix[3]) / Math.SQRT2);
      const localTolerance = Math.max(1e-4, baseToleranceMm / Math.max(1e-6, matrixScale * estimatedScale));
      const strokeOnly = explicitFillNone && (stroked || isLineLike);
      const strokeHex = normalizeStrokeColor(style.stroke);
      const firstAdded = rawSubpaths.length;

      const pushPoints = (pts: Point2D[], closed: boolean) => {
        const mapped = pts.map((p) => toPoint2D(apply(matrix, [p.x, p.y])));
        totalVertices += mapped.length;
        if (totalVertices > 100_000) {
          throw new Error('SVG 100.000 köşe sınırını aşıyor.');
        }
        rawSubpaths.push({
          closed,
          points: mapped,
          owner: el,
          fillRule: style.fillRule,
          strokeOnly,
          strokeHex,
        });
      };

      if (tag === 'path') {
        const d = el.getAttribute('d');
        if (d) {
          if (/[cCsSqQtTaA]/.test(d)) hasCurvedGeometry = true;
          for (const sp of parseSvgPathData(d, localTolerance)) {
            pushPoints(sp.points, sp.closed);
          }
        }
      } else if (tag === 'polygon') {
        const pts = parsePointsAttr(el.getAttribute('points'));
        if (pts.length >= 3) pushPoints(pts, true);
      } else if (tag === 'polyline') {
        const pts = parsePointsAttr(el.getAttribute('points'));
        if (pts.length >= 2) pushPoints(pts, false);
      } else if (tag === 'line') {
        const x1 = Number(el.getAttribute('x1') ?? 0);
        const y1 = Number(el.getAttribute('y1') ?? 0);
        const x2 = Number(el.getAttribute('x2') ?? 0);
        const y2 = Number(el.getAttribute('y2') ?? 0);
        if ([x1, y1, x2, y2].every(Number.isFinite)) {
          pushPoints(
            [
              { x: x1, y: y1 },
              { x: x2, y: y2 },
            ],
            false,
          );
        }
      } else if (tag === 'rect') {
        const x = Number(el.getAttribute('x') ?? 0);
        const y = Number(el.getAttribute('y') ?? 0);
        const w = Number(el.getAttribute('width') ?? 0);
        const h = Number(el.getAttribute('height') ?? 0);
        const rx = Number(el.getAttribute('rx') ?? 0);
        const ry = Number(el.getAttribute('ry') ?? 0);
        if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
          if (rx > 0 || ry > 0) hasCurvedGeometry = true;
          pushPoints(flattenRoundedRect(x, y, w, h, rx, ry, localTolerance), true);
        }
      } else if (tag === 'circle') {
        const cx = Number(el.getAttribute('cx') ?? 0);
        const cy = Number(el.getAttribute('cy') ?? 0);
        const r = Number(el.getAttribute('r') ?? 0);
        if (Number.isFinite(r) && r > 0) {
          hasCurvedGeometry = true;
          pushPoints(flattenEllipseRing(cx, cy, r, r, localTolerance), true);
        }
      } else if (tag === 'ellipse') {
        const cx = Number(el.getAttribute('cx') ?? 0);
        const cy = Number(el.getAttribute('cy') ?? 0);
        const rx = Number(el.getAttribute('rx') ?? 0);
        const ry = Number(el.getAttribute('ry') ?? 0);
        if (Number.isFinite(rx) && Number.isFinite(ry) && rx > 0 && ry > 0) {
          hasCurvedGeometry = true;
          pushPoints(flattenEllipseRing(cx, cy, rx, ry, localTolerance), true);
        }
      }

      if (rawSubpaths.length === firstAdded) {
        throw new Error('Bir SVG çizimi okunamadı; eksik veya desteklenmeyen ölçüleri kontrol edin.');
      }
      return;
    }

    for (const child of Array.from(el.children)) {
      collect(child, matrix, style, useStack);
    }
  };

  collect(svgEl, IDENTITY, defaultStyle, [], true);

  if (rawSubpaths.length === 0) {
    throw new Error('SVG içinde desteklenen çizim öğesi (path, polygon, polyline, line, rect, circle, ellipse) bulunamadı.');
  }

  interface ClosedItem {
    points: Point2D[];
    owner?: Element;
    fillRule: 'evenodd' | 'nonzero';
    strokeOnly: boolean;
    strokeHex?: string;
  }
  interface OpenItem {
    points: Point2D[];
    strokeHex?: string;
  }

  const closedRings: ClosedItem[] = [];
  const openItems: OpenItem[] = [];

  for (const sp of rawSubpaths) {
    const cleaned = cleanRing(sp.points, sp.closed);
    const endsMatch =
      cleaned.length >= 3 &&
      Math.hypot(cleaned[0].x - cleaned[cleaned.length - 1].x, cleaned[0].y - cleaned[cleaned.length - 1].y) <= 1e-3;
    const treatClosed = sp.closed || endsMatch;
    if (treatClosed) {
      const ring = endsMatch && !sp.closed ? cleaned.slice(0, -1) : cleaned;
      if (ring.length >= 3 && Math.abs(signedArea(ring)) > 1e-6) {
        closedRings.push({
          points: ring,
          owner: sp.owner,
          fillRule: sp.fillRule,
          strokeOnly: sp.strokeOnly,
          strokeHex: sp.strokeHex,
        });
      }
    } else if (cleaned.length >= 2) {
      openItems.push({ points: cleaned, strokeHex: sp.strokeHex });
    }
  }

  let outer: Point2D[];
  let holes: Point2D[][] = [];
  let extraComponents: ShapeComponent[] = [];
  let detailContours: ShapeDetailContour[] = [];
  let openPaths: ShapeOpenPath[] = [];
  let isOpen = false;

  if (closedRings.length > 0) {
    const groups = new Map<Element | undefined, ClosedItem[]>();
    for (const item of closedRings) {
      const list = groups.get(item.owner) ?? [];
      list.push(item);
      groups.set(item.owner, list);
    }

    const components: (ShapeComponent & { strokeOnly: boolean; strokeHex?: string })[] = [];
    for (const [, items] of groups) {
      const sorted = [...items].sort((a, b) => Math.abs(signedArea(b.points)) - Math.abs(signedArea(a.points)));
      const rule = sorted[0]?.fillRule ?? 'nonzero';
      const groupComponents: (ShapeComponent & { strokeOnly: boolean; strokeHex?: string })[] = [];
      for (const item of sorted) {
        const parent = groupComponents.find((c) => item.points.every((pt) => pointInRing(pt, c.outer)));
        if (!parent) {
          groupComponents.push({
            outer: item.points,
            holes: [],
            strokeOnly: item.strokeOnly,
            strokeHex: item.strokeHex,
          });
          continue;
        }
        if (parent.holes.some((h) => item.points.some((pt) => pointInRing(pt, h)))) {
          // Delik içindeki daha derin kontur detay konturu olarak korunur (nesting DXF/CAD uyumu)
          detailContours.push({
            points: item.points,
            strokeHex: item.strokeHex ?? '#0f766e',
          });
          continue;
        }
        if (rule !== 'evenodd' && Math.sign(signedArea(item.points)) === Math.sign(signedArea(parent.outer))) {
          if (item.strokeOnly) {
            detailContours.push({
              points: item.points,
              strokeHex: item.strokeHex ?? '#0f766e',
            });
            continue;
          }
          throw new Error('İç içe çizgilerin dolgu yönü belirsiz; SVG dolgu kuralını düzenleyin.');
        }
        parent.holes.push(item.points);
      }
      components.push(...groupComponents);
    }

    // Bağımsız bileşenler arası ilişki:
    // - İkisi de dolguluysa ve örtüşüyorsa belirsiz birleştirme hatası ver.
    // - İçteki/kesişen kontur yalnızca çizgi (fill="none") ise CAD detay konturu (veya delik) olarak koru.
    const sortedComponents = [...components].sort(
      (a, b) => Math.abs(signedArea(b.outer)) - Math.abs(signedArea(a.outer)),
    );
    const keptComponents: typeof sortedComponents = [];
    for (const comp of sortedComponents) {
      let handledAsDetail = false;
      for (const existing of keptComponents) {
        const touches = boundariesTouch(comp.outer, existing.outer);
        const insideExisting = comp.outer.every((p) => pointInRing(p, existing.outer));
        const someInside =
          comp.outer.some((p) => pointInRing(p, existing.outer)) ||
          existing.outer.some((p) => pointInRing(p, comp.outer));
        if (!touches && !someInside) continue;

        if (comp.strokeOnly) {
          // Stroke-only (CAD) iç kontur: mevcut parçanın içinde ve diğer deliklerle kesişmiyorsa detay/delik olur
          if (insideExisting && existing.strokeOnly && !existing.holes.some((h) => boundariesTouch(comp.outer, h) || comp.outer.some((p) => pointInRing(p, h)))) {
            existing.holes.push(comp.outer);
            for (const h of comp.holes) detailContours.push({ points: h, strokeHex: comp.strokeHex ?? '#0f766e' });
          } else {
            detailContours.push({ points: comp.outer, strokeHex: comp.strokeHex ?? '#0f766e' });
            for (const h of comp.holes) detailContours.push({ points: h, strokeHex: comp.strokeHex ?? '#0f766e' });
          }
          handledAsDetail = true;
          break;
        }
        throw new Error('Birbiriyle örtüşen SVG şekillerini önce birleştirin.');
      }
      if (!handledAsDetail) keptComponents.push(comp);
    }

    outer = keptComponents[0].outer;
    holes = keptComponents[0].holes;
    extraComponents = keptComponents.slice(1).map((c) => ({ outer: c.outer, holes: c.holes }));
    openPaths = openItems.map((item) => ({
      points: item.points,
      strokeHex: item.strokeHex ?? '#b45309',
    }));
    if (openPaths.length > 0) {
      warnings.push(`${openPaths.length} açık SVG çizgisi detay/çizgi katmanı olarak korundu.`);
    }
  } else if (openItems.length > 0) {
    isOpen = true;
    const sortedOpen = [...openItems].sort((a, b) => polylineLength(b.points) - polylineLength(a.points));
    outer = sortedOpen[0].points;
    openPaths = sortedOpen.slice(1).map((item) => ({
      points: item.points,
      strokeHex: item.strokeHex ?? '#b45309',
    }));
  } else {
    throw new Error('SVG içindeki çizim çok küçük veya geçersiz.');
  }

  const allPts: Point2D[] = [
    ...outer,
    ...holes.flat(),
    ...extraComponents.flatMap((c) => [...c.outer, ...c.holes.flat()]),
    ...detailContours.flatMap((d) => d.points),
    ...openPaths.flatMap((p) => p.points),
  ];
  const minX = Math.min(...allPts.map((p) => p.x));
  const maxX = Math.max(...allPts.map((p) => p.x));
  const minY = Math.min(...allPts.map((p) => p.y));
  const maxY = Math.max(...allPts.map((p) => p.y));
  const rawW = maxX - minX;
  const rawH = maxY - minY;

  let sx: number;
  let sy: number;
  if (hasValidViewBox && (physicalW || physicalH)) {
    sx = physicalW ? physicalW / viewBoxParts[2] : physicalH! / viewBoxParts[3];
    sy = physicalH ? physicalH / viewBoxParts[3] : sx;
    if (!/^none(?:\s|$)/i.test(aspect)) sx = sy = Math.min(sx, sy);
  } else if (!hasValidViewBox && (physicalW || physicalH)) {
    sx = sy = 25.4 / 96;
  } else {
    if (rawW <= 1e-6) throw new Error('Fiziksel ölçüsü olmayan dikey çizginin ölçeği belirlenemedi.');
    sx = sy = 80 / rawW;
    warnings.push('SVG fiziksel ölçü içermiyor; genişlik geçici olarak 80 mm kabul edildi. Ölçüyü kontrol edin.');
  }
  if (hasCurvedGeometry) {
    warnings.push('SVG eğrileri toleranslı yaklaşık çizgilerle temsil edilir; kesim öncesi ölçüyü kontrol edin.');
  }

  const mapToMm = (ring: Point2D[]): Point2D[] =>
    ring.map((p) => ({
      x: Number(((p.x - minX) * sx).toFixed(6)),
      y: Number(((p.y - minY) * sy).toFixed(6)),
    }));

  outer = mapToMm(outer);
  holes = holes.map(mapToMm);
  extraComponents = extraComponents.map((c) => ({ outer: mapToMm(c.outer), holes: c.holes.map(mapToMm) }));
  detailContours = detailContours.map((d) => ({ ...d, points: mapToMm(d.points) }));
  openPaths = openPaths.map((p) => ({ ...p, points: mapToMm(p.points) }));

  const baseName = fileName.replace(/\.svg$/i, '').trim() || 'Yüklenen Şekil';
  const hasHoles = holes.length > 0 || extraComponents.some((c) => c.holes.length > 0);
  const descParts: string[] = [];
  if (isOpen) {
    descParts.push(openPaths.length > 0 ? `${openPaths.length + 1} açık çizgi` : 'açık SVG çizgisi');
  } else {
    if (extraComponents.length > 0) descParts.push(`${extraComponents.length + 1} parça`);
    if (hasHoles) descParts.push('iç boşluklu');
    if (detailContours.length > 0) descParts.push(`${detailContours.length} detay`);
    if (openPaths.length > 0) descParts.push(`${openPaths.length} açık çizgi`);
  }

  const importWarning = warnings.length > 0 ? warnings.join(' ') : undefined;

  return {
    id: 'custom-svg',
    name: baseName,
    description: isOpen
      ? openPaths.length > 0
        ? `Yüklenen açık SVG (${openPaths.length + 1} çizgi)`
        : 'Yüklenen açık SVG çizgisi'
      : descParts.length > 0
        ? `SVG (${descParts.join(' · ')})`
        : 'Yüklenen SVG şekli',
    sourceFormat: 'svg',
    hasHoles,
    isOpen,
    importWarning,
    importWarnings: warnings.length > 0 ? warnings : undefined,
    outer,
    holes,
    extraComponents: extraComponents.length > 0 ? extraComponents : undefined,
    detailContours: detailContours.length > 0 ? detailContours : undefined,
    openPaths: openPaths.length > 0 ? openPaths : undefined,
    widthMm: Number((rawW * sx).toFixed(6)),
    heightMm: Number((rawH * sy).toFixed(6)),
  };
}

