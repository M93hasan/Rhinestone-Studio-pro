import { calculateCostSummary, type StoneCostConfig } from './costCalculator';
import { mirrorShapeAndStones, scaleTemplate } from './footwearTools';
import type { StoneSizeSpec } from '../types/studio';
import type { PlacedStone, ShapePreset } from '../types/studio';

export interface ShoeGrade {
  size: number;
  widthMm: number;
  mirror: boolean;
}

// A pair uses two identical stone lists. Round waste per SKU over the whole order.
export function pairOrder(sizes:StoneSizeSpec[], stones:PlacedStone[], config:StoneCostConfig) {
  if (!Number.isSafeInteger(config.orderQuantity) || config.orderQuantity<1 ||
      !Number.isFinite(config.wastagePercent) || config.wastagePercent<0 || config.wastagePercent>50)
    throw Error('Sipariş pozitif tam sayı, fire %0–50 olmalı.');
  const known=new Set(sizes.map(s=>s.id));
  if (known.size!==sizes.length || stones.some(s=>!known.has(s.sizeId)))
    throw Error('Taş kataloğu eksik veya yinelenen boy içeriyor.');
  const counts:Record<string,number>=Object.create(null);
  for (const s of stones) counts[s.sizeId]=(counts[s.sizeId]??0)+2;
  for (const id of Object.keys(counts)) {
    const price=config.unitPrices[id];
    if (Object.hasOwn(config.unitPrices,id) && (!Number.isFinite(price) || price<0))
      throw Error('Taş fiyatı geçersiz.');
  }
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
  const template=scaleTemplate(shape,scale,shape.name+'-'+grade.size);
  const placed=stones.map(s=>({...s,x:s.x*scale,y:s.y*scale}));
  if (!grade.mirror) return {shape:template,stones:placed};
  return mirrorShapeAndStones(template,placed);
}
