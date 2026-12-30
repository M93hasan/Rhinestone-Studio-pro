import type { Point, StoneSize, PlacedStone } from './placement.mjs';

type FillInput = {
  outer: Point[];
  holes?: Point[][];
  gap: number;
  edgeGap?: number;
  gapBasis: 'stone' | 'hole' | 'both';
};

export function placeWavyRows(
  v: FillInput & {
    size: StoneSize;
    amplitude?: number;
    wavelength?: number;
    zigzag?: boolean;
  },
): PlacedStone[];

export function placeMosaic(v: FillInput & { sizes: StoneSize[] }): PlacedStone[];

export function placeSteppedRings(
  v: FillInput & {
    sizes: StoneSize[];
    ringGap?: number;
  },
): PlacedStone[];

export function placeRegional(
  v: FillInput & {
    sizes: StoneSize[];
    step?: number;
    seed?: number;
    axis?: 'vertical' | 'horizontal';
    split?: number;
    first?: 'grid' | 'honeycomb' | 'natural-mixed';
    third?: 'grid' | 'honeycomb' | 'natural-mixed';
    second?: 'grid' | 'honeycomb' | 'natural-mixed';
  },
): PlacedStone[];

export function placeMultipleLines(v: {
  rings: { points: Point[]; closed: boolean }[];
  size: StoneSize;
  gap: number;
  gapBasis: 'stone' | 'hole' | 'both';
  lineOffset?: number;
  side?: 'both' | 'left' | 'right';
  rowCount?: number;
}): PlacedStone[];
