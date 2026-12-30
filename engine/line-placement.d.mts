import type { Point, StoneSize, PlacedStone } from './placement.mjs';
/** Experimental polyline placement, in mm. The non-selected diameter is not checked. */
export function placeAlongLine(options: {
  points: Point[]; closed?: boolean; size: StoneSize; gap: number;
  gapBasis: 'stone' | 'hole' | 'both'; startOffset?: number; normalOffset?: number; refine?: boolean;
}): { stones: PlacedStone[]; rejected: number; length: number };

