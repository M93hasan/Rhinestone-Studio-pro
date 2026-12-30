import { calculatePlacement } from './realPlacement';
import { MAX_CUT_EXPORT_STONES } from './exportLimits';
import type {
  PlacedStone,
  PlacementResult,
  PlacementSettings,
  Point2D,
  ShapePreset,
  StoneSizeSpec,
} from '../types/studio';

/** Standart EU ayakkabı numarası başına ortalama boy artışı (mm) */
export const EU_SIZE_LENGTH_STEP_MM = 6.67;

export interface GradedShoeSizeResult {
  euSize: number;
  side: 'left' | 'right';
  shape: ShapePreset;
  result: PlacementResult;
  exportable: boolean;
}

function getBounds(pts: Point2D[]) {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return { minX, maxX, minY, maxY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
}

/**
 * Şekli ve yerleştirilmiş taşları yatay eksende aynalayarak eş (Sağ / Sol) ayakkabı çifti üretir.
 */
export function mirrorShapeAndStones(
  shape: ShapePreset,
  stones: PlacedStone[],
): { shape: ShapePreset; stones: PlacedStone[] } {
  const b = getBounds(shape.outer);
  const cx = (b.minX + b.maxX) / 2;
  const flipPt = (p: Point2D): Point2D => ({ x: Number((2 * cx - p.x).toFixed(6)), y: p.y });

  const mirroredShape: ShapePreset = {
    ...shape,
    name: `${shape.name} (Ayna Çift)`,
    outer: shape.outer.map(flipPt),
    holes: shape.holes.map((ring) => ring.map(flipPt)),
    extraComponents: shape.extraComponents?.map((c) => ({
      ...c,
      outer: c.outer.map(flipPt),
      holes: c.holes.map((ring) => ring.map(flipPt)),
    })),
    detailContours: shape.detailContours?.map((d) => ({ ...d, points: d.points.map(flipPt) })),
    openPaths: shape.openPaths?.map((p) => ({ ...p, points: p.points.map(flipPt) })),
    auxMarks: shape.auxMarks?.map((m) => ({ ...m, point: flipPt(m.point) })),
  };

  const mirroredStones: PlacedStone[] = stones.map((s) => ({
    ...s,
    x: Number((2 * cx - s.x).toFixed(6)),
    angle: s.angle !== undefined ? ((360 - s.angle) % 360 + 360) % 360 : undefined,
  }));

  return { shape: mirroredShape, stones: mirroredStones };
}

/**
 * Baz EU numarasından hedef EU numarasına şekli orantılı ölçekler.
 */
export function scaleShapeForEuSize(
  shape: ShapePreset,
  baseEuSize: number,
  targetEuSize: number,
): ShapePreset {
  if (baseEuSize === targetEuSize) return shape;
  const b = getBounds(shape.outer);
  const majorDim = Math.max(b.width, b.height);
  const deltaSizes = targetEuSize - baseEuSize;
  const targetMajor = Math.max(10, majorDim + deltaSizes * EU_SIZE_LENGTH_STEP_MM);
  const factor = targetMajor / majorDim;
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const scalePt = (p: Point2D): Point2D => ({
    x: Number((cx + (p.x - cx) * factor).toFixed(4)),
    y: Number((cy + (p.y - cy) * factor).toFixed(4)),
  });

  return {
    ...shape,
    name: `${shape.name} (${targetEuSize} No)`,
    outer: shape.outer.map(scalePt),
    holes: shape.holes.map((ring) => ring.map(scalePt)),
    extraComponents: shape.extraComponents?.map((c) => ({
      ...c,
      outer: c.outer.map(scalePt),
      holes: c.holes.map((ring) => ring.map(scalePt)),
    })),
    detailContours: shape.detailContours?.map((d) => ({ ...d, points: d.points.map(scalePt) })),
    openPaths: shape.openPaths?.map((p) => ({ ...p, points: p.points.map(scalePt) })),
    auxMarks: shape.auxMarks?.map((m) => ({ ...m, point: scalePt(m.point) })),
    widthMm: Number((shape.widthMm * factor).toFixed(1)),
    heightMm: Number((shape.heightMm * factor).toFixed(1)),
  };
}

/**
 * Belirtilen EU numara aralığı için (isteğe bağlı sağ/sol çiftli) toplu yerleşim hesaplar.
 */
export function generateShoeGradingBatch(args: {
  shape: ShapePreset;
  sizes: StoneSizeSpec[];
  settings: PlacementSettings;
  baseEuSize: number;
  minEuSize: number;
  maxEuSize: number;
  includePairMirror: boolean;
}): GradedShoeSizeResult[] {
  const { shape, sizes, settings, baseEuSize, minEuSize, maxEuSize, includePairMirror } = args;
  const start = Math.max(20, Math.min(50, Math.min(minEuSize, maxEuSize)));
  const end = Math.max(20, Math.min(50, Math.max(minEuSize, maxEuSize)));
  const batch: GradedShoeSizeResult[] = [];

  for (let eu = start; eu <= end; eu++) {
    const gradedShape = scaleShapeForEuSize(shape, baseEuSize, eu);
    const leftResult = calculatePlacement(gradedShape, sizes, settings);
    batch.push({
      euSize: eu,
      side: 'left',
      shape: gradedShape,
      result: leftResult,
      exportable: leftResult.totalStones > 0 && leftResult.totalStones <= MAX_CUT_EXPORT_STONES,
    });

    if (includePairMirror) {
      const mirrored = mirrorShapeAndStones(gradedShape, leftResult.stones);
      batch.push({
        euSize: eu,
        side: 'right',
        shape: mirrored.shape,
        result: { ...leftResult, stones: mirrored.stones },
        exportable: leftResult.totalStones > 0 && leftResult.totalStones <= MAX_CUT_EXPORT_STONES,
      });
    }
  }

  return batch;
}
