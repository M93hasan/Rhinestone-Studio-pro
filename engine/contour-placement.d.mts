import type { GapBasis, PlacedStone, Point, StoneSize } from './placement.mjs';

export interface ContourPlacementOptions {
  outer: Point[];
  holes?: Point[][];
  size: StoneSize;
  gap: number;
  edgeGap?: number;
  gapBasis: GapBasis;
  rings?: number;
}

/** Places one fixed stone size strictly inside the shape along outer and hole boundaries. */
export function placeContourStones(options: ContourPlacementOptions): PlacedStone[];
