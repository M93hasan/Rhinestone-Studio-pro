import type { PlacedStone, Point, StoneSize } from './placement.mjs';

export interface NaturalVariantOptions {
  outer: Point[];
  holes?: Point[][];
  sizes: StoneSize[];
  gap: number;
  edgeGap?: number;
  gapBasis: 'stone' | 'hole' | 'both';
  step?: number;
  seed?: number;
  density?: number;
  ratios?: Record<string, number>;
}

export function placeNaturalSparse(options: NaturalVariantOptions): PlacedStone[];
export function placeFreeMix(options: NaturalVariantOptions): PlacedStone[];
