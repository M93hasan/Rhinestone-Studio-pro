export interface Point {
  x: number;
  y: number;
}

export interface StoneSize {
  id: string;
  stoneDiameter: number;
  holeDiameter: number;
}

export interface GridPlacementOptions {
  outer: Point[];
  holes?: Point[][];
  size: StoneSize;
  gap: number;
  edgeGap?: number;
  gapBasis: 'stone' | 'hole' | 'both';
  pattern?: 'grid' | 'honeycomb';
}

export interface PlacedStone {
  x: number;
  y: number;
  id: string;
  stoneDiameter: number;
  holeDiameter: number;
}

export function placeGridStones(options: GridPlacementOptions): PlacedStone[];
