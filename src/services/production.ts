import { calculateCostSummary, type StoneCostConfig } from './costCalculator';
import { mirrorShapeAndStones } from './footwearTools';
import type { StoneSizeSpec } from '../types/studio';
import type { PlacedStone, Point2D, ShapePreset } from '../types/studio';

export interface ShoeGrade {
  size: number;
  widthMm: number;
  mirror: boolean;
}

// A pair uses two identical stone lists. Round waste per SKU over the whole order.
export function pairOrder(sizes:StoneSizeSpec[], stones:PlacedStone[], config:StoneCostConfig) {
  const counts:Record<string,number>=Object.create(null);
  for (const s of stones) counts[s.sizeId]=(counts[s.sizeId]??0)+2;
  const summary=calculateCostSummary(sizes,counts,config);
  return {counts,summary,pairCost:summary.grandTotalCost/config.orderQuantity,
    complete:summary.rows.every(row=>Object.hasOwn(config.unitPrices,row.sizeId))};
}

// Grade from the original template every time. Only the template and centres
// scale. The shared cut validator must check spacing again before authorization.
export function gradeShoe(shape: ShapePreset, stones: PlacedStone[], grade: ShoeGrade) {
  const scale=grade.widthMm/shape.widthMm;
  if (!Number.isFinite(scale) || scale<=0 || !Number.isFinite(grade.size) || grade.size<=0)
    throw Error('Numara ve hedef genişlik pozitif olmalı.');
  const point=({x,y}:Point2D)=>({x:x*scale,y:y*scale});
  const ring=(points:Point2D[])=>points.map(point);
  const template:ShapePreset={
    ...shape, name:shape.name+'-'+grade.size,
    widthMm:grade.widthMm,heightMm:shape.heightMm*scale,
    outer:ring(shape.outer),holes:shape.holes.map(ring),
    extraComponents:shape.extraComponents?.map(c=>({...c,outer:ring(c.outer),holes:c.holes.map(ring)})),
    detailContours:shape.detailContours?.map(d=>({...d,points:ring(d.points)})),
    openPaths:shape.openPaths?.map(d=>({...d,points:ring(d.points)})),
    auxMarks:shape.auxMarks?.map(m=>m.kind==='point'?{...m,point:point(m.point)}:
      {...m,point:point(m.point),heightMm:m.heightMm*scale}),
  };
  const placed=stones.map(s=>({...s,...point(s)}));
  if (!grade.mirror) return {shape:template,stones:placed};
  const mirrored=mirrorShapeAndStones(template,placed);
  mirrored.shape.auxMarks=mirrored.shape.auxMarks?.map(m=>m.kind==='point'?m:{...m,rotationDeg:180-m.rotationDeg});
  return mirrored;
}
