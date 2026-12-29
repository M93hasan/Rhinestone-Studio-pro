/** Experimental interface. Coordinates, diameters and distances are in mm. */
export interface Point { x: number; y: number }
export interface StoneSize { id: string; stoneDiameter: number; holeDiameter: number }
export interface PlacementOptions {
  outer: Point[];
  holes?: Point[][];
  sizes: StoneSize[];
  gap: number;
  edgeGap?: number;
  /** Applies to separation and boundary clearance; the other diameter is not checked. */
  gapBasis: 'stone' | 'hole';
  step?: number;
  seed?: number;
  refine?: boolean;
  existingStones?: PlacedStone[];
  ratios?: Record<string, number>;
}
export type PlacedStone = Point & StoneSize;
/** Synchronous; run in a Web Worker for interactive browser applications. */
export function placeStones(options: PlacementOptions): PlacedStone[];

