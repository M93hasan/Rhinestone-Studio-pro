import type { PlacedStone, Point, StoneSize } from './placement.mjs';

export interface DiagonalRowsOptions {
  outer: Point[];
  holes?: Point[][];
  size: StoneSize;
  gap: number;
  edgeGap?: number;
  gapBasis: 'stone' | 'hole' | 'both';
  angleDeg?: number;
  rowGap?: number;
}

export interface CenterPatternOptions {
  outer: Point[];
  holes?: Point[][];
  size: StoneSize;
  gap: number;
  edgeGap?: number;
  gapBasis: 'stone' | 'hole' | 'both';
  centerOffsetX?: number;
  centerOffsetY?: number;
  ringGap?: number;
}

export interface RadialOutwardOptions {
  outer: Point[];
  holes?: Point[][];
  sizes: StoneSize[];
  gap: number;
  edgeGap?: number;
  gapBasis: 'stone' | 'hole' | 'both';
  centerOffsetX?: number;
  centerOffsetY?: number;
  density?: number;
  radialDirection?: 'uniform' | 'center-dense' | 'edge-dense';
  seed?: number;
}

export interface PatternWithWarningResult {
  stones: PlacedStone[];
  warning?: string;
}

export function placeDiagonalRows(options: DiagonalRowsOptions): PlacedStone[];
export function placeCircularRings(options: CenterPatternOptions): PatternWithWarningResult;
export function placeSpiralStones(options: CenterPatternOptions): PatternWithWarningResult;
export function placeRadialOutward(options: RadialOutwardOptions): PatternWithWarningResult;
