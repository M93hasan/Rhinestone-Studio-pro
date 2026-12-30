import type { PlacedStone, Point, StoneSize } from './placement.mjs';

export type GradientDirection = 'right' | 'left' | 'down' | 'up';

export interface DensityGradientOptions {
  outer: Point[];
  holes?: Point[][];
  sizes: StoneSize[];
  gap: number;
  edgeGap?: number;
  gapBasis: 'stone' | 'hole' | 'both';
  direction?: GradientDirection;
  axis?: {start:Point; end:Point};
  startDensity?: number;
  endDensity?: number;
  step?: number;
  seed?: number;
}

export interface SizeGradientOptions {
  outer: Point[];
  holes?: Point[][];
  sizes: StoneSize[];
  gap: number;
  edgeGap?: number;
  gapBasis: 'stone' | 'hole' | 'both';
  direction?: GradientDirection;
  step?: number;
  seed?: number;
}

export function placeDensityGradient(options: DensityGradientOptions): PlacedStone[];
export function placeSizeGradient(options: SizeGradientOptions): PlacedStone[];
