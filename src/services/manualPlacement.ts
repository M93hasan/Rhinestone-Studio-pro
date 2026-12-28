import { checkClearances } from '../../engine/clearance.mjs';
import { checkBoundaries } from './boundaryCheck';
import type { PlacementResult, PlacementSettings, PlacedStone, Point2D, ShapePreset, StoneSizeSpec } from '../types/studio';

export type ManualAction = {type:'add';point:Point2D;size:StoneSizeSpec} | {type:'move';id:string;point:Point2D} | {type:'remove';id:string};
/** Applies an edit only when it doesn't create new clearance or boundary violations. */
export function editPlacement(result:PlacementResult,shape:ShapePreset,settings:PlacementSettings,action:ManualAction):PlacementResult {
  let stones:PlacedStone[];
  if(action.type==='add') {
    if(!Number.isFinite(action.point.x)||!Number.isFinite(action.point.y)) throw new Error('Geçersiz konum.');
    const size=action.size;
    const id=`manual-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
    stones=[...result.stones,{id,x:action.point.x,y:action.point.y,sizeId:size.id,ssCode:size.ssCode,stoneDiameter:size.stoneDiameter,holeDiameter:size.holeDiameter,colorHex:size.colorHex}];
  } else {
    if(!result.stones.some(s=>s.id===action.id)) throw new Error('Taş bulunamadı.');
    if(action.type==='move'&&(!Number.isFinite(action.point.x)||!Number.isFinite(action.point.y))) throw new Error('Geçersiz konum.');
    stones=action.type==='remove'?result.stones.filter(s=>s.id!==action.id):result.stones.map(s=>s.id===action.id?{...s,x:action.point.x,y:action.point.y}:s);
  }
  const lineMode=['line','double-line','multi-line'].includes(settings.layoutMode);
  const clearance=checkClearances(stones,{stoneGap:settings.gap,holeGap:settings.gap,maxExamples:0});
  const boundary=lineMode?undefined:checkBoundaries(shape,stones,settings.edgeGap);
  if(action.type!=='remove' && (clearance.stone.violations>(result.clearance?.stone.violations ?? 0) || clearance.hole.violations>(result.clearance?.hole.violations ?? 0) || (boundary && (boundary.stoneViolations>(result.boundary?.stoneViolations ?? 0) || boundary.holeViolations>(result.boundary?.holeViolations ?? 0))))) throw new Error('Bu konumda taş veya delik aralığı ya da şekil sınırı ihlali oluşuyor.');
  const countsBySize=Object.fromEntries(settings.selectedSizeIds.map(id=>[id,0]));
  for(const stone of stones) countsBySize[stone.sizeId]=(countsBySize[stone.sizeId]??0)+1;
  return {...result,stones,totalStones:stones.length,countsBySize,clearance,boundary};
}
