import type { Point, StoneSize, PlacedStone } from './placement.mjs';
type Fill = {outer:Point[];holes?:Point[][];gap:number;edgeGap?:number;gapBasis:'stone'|'hole'};
export function placeWavyRows(v:Fill & {size:StoneSize; amplitude?:number;wavelength?:number;zigzag?:boolean}):PlacedStone[];
export function placeMosaic(v:Fill & {sizes:StoneSize[]}):PlacedStone[];
export function placeSteppedRings(v:Fill & {sizes:StoneSize[];ringGap?:number}):PlacedStone[];
export function placeRegional(v:Fill & {sizes:StoneSize[];step?:number;seed?:number;axis?:'vertical'|'horizontal';split?:number;first?:'grid'|'honeycomb'|'natural-mixed';second?:'grid'|'honeycomb'|'natural-mixed'}):PlacedStone[];
export function placeMultipleLines(v:{rings:{points:Point[];closed:boolean}[];size:StoneSize;gap:number;gapBasis:'stone'|'hole';lineOffset?:number;side?:'both'|'left'|'right';rowCount?:number}):PlacedStone[];
