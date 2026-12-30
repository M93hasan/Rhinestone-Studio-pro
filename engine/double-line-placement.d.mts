import type { PlacedStone, Point, StoneSize } from './placement.mjs';

export interface DoubleLineRing {
  points: Point[];
  closed: boolean;
}

export interface DoubleLineOptions {
  rings: DoubleLineRing[];
  size: StoneSize;
  gap: number;
  gapBasis: 'stone' | 'hole' | 'both';
  lineOffset?: number;
  side?: 'both' | 'left' | 'right';
}

export function placeDoubleLine(options: DoubleLineOptions): PlacedStone[];
