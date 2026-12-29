import type { PlacementSettings, Point2D, ShapePreset } from '../types/studio';

export type Axis = NonNullable<PlacementSettings['gradientAxis']>;

export function validAxis(value: unknown): value is Axis {
  const axis = value as Axis | undefined;
  const valid = (p?: Point2D) => p && [p.x,p.y].every(n => Number.isFinite(n) && n>=0 && n<=1);
  return !!axis && !!valid(axis.start) && !!valid(axis.end) &&
    Math.hypot(axis.start.x-axis.end.x,axis.start.y-axis.end.y)>1e-6;
}

// Relative endpoints follow a new shoe size. All components share one axis.
export function gradientBounds(shape: ShapePreset) {
  let x=Infinity, y=Infinity, right=-Infinity, bottom=-Infinity;
  for (const part of [shape,...(shape.extraComponents ?? [])]) {
    for (const p of part.outer) {
      x=Math.min(x,p.x); y=Math.min(y,p.y);
      right=Math.max(right,p.x); bottom=Math.max(bottom,p.y);
    }
  }
  return {x,y,w:right-x,h:bottom-y};
}

export function absoluteAxis(shape: ShapePreset, axis: Axis) {
  const {x,y,w,h}=gradientBounds(shape);
  const point=(p:Point2D)=>({x:x+p.x*w,y:y+p.y*h});
  return {start:point(axis.start),end:point(axis.end)};
}
