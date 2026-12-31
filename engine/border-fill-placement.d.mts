import type { PlacedStone, Point, StoneSize } from './placement.mjs';

export interface BorderFillOptions {
  outer: Point[];
  holes?: Point[][];
  borderSize: StoneSize;
  tagContour?: boolean;
  fillType?: 'natural-mixed' | 'grid' | 'honeycomb';
  fillSizes?: StoneSize[];
  fillSize?: StoneSize;
  gap: number;
  edgeGap?: number;
  gapBasis: 'stone' | 'hole' | 'both';
  step?: number;
  seed?: number;
  ratios?: Record<string, number>;
}

export function placeBorderAndFill(options: BorderFillOptions): PlacedStone[];
