import {distribute} from './editGeometry';
import { checkClearances } from '../../engine/clearance.mjs';
import type { PlacedStone, PlacementSettings, Point2D, ShapePreset, StoneSizeSpec } from '../types/studio';
import { blockedReason, manualStone, type Edit } from './manualPlacement';

export type Transform = 'move'|'copy'|'rotate'|'mirrorX'|'mirrorY'|'row'|'column'|'spaceX'|'spaceY'|'resize'|'group'|'ungroup'|'lock'|'unlock'|'delete';

export function center(stones: PlacedStone[]) {
  const sum=stones.reduce((p,s)=>({x:p.x+s.x,y:p.y+s.y}),{x:0,y:0});
  return {x:sum.x/stones.length,y:sum.y/stones.length};
}

// Validate the complete operation before writing a single history entry.
export function transformSelection(stones: PlacedStone[], selected: PlacedStone[], shape: ShapePreset,
  settings: PlacementSettings, size: StoneSizeSpec, action: Transform, serial: number,
  delta: Point2D={x:0,y:0}, angle=90): {edits:Edit[]; added:PlacedStone[]; error:string} {
  const fail=(error:string)=>({edits:[],added:[],error});
  if (!selected.length || !Number.isFinite(angle+delta.x+delta.y)) return fail('Geçerli bir seçim ve değer gerekli.');
  if (action!=='unlock' && action!=='copy' && selected.some(p=>p.locked)) return fail('Önce seçimin kilidini aç.');
  const axis=action==='spaceX'?'x':action==='spaceY'?'y':undefined;
  if (axis && selected.length<3) return fail('Eşit aralık için en az üç taş seç.');
  const positions=axis?distribute(selected,axis):undefined;
  const set=new Set(selected);
  const groupId='group:'+Date.now()+':'+serial;
  const remaining=action==='copy' ? stones : stones.filter(p=>!set.has(p));
  if (action==='copy' && stones.length+selected.length>20000) return fail('20.000 taş sınırı aşılır.');
  const edits:Edit[]=action==='copy' ? [] : selected.map(stone=>({kind:'erase',stone}));
  const added:PlacedStone[]=[];
  const c=center(selected), r=angle*Math.PI/180;
  if (action!=='delete') for (const p of selected) {
    let {x,y}=p;
    if (action==='move'||action==='copy') { x+=delta.x; y+=delta.y; }
    if (action==='rotate') {
      x=c.x+(p.x-c.x)*Math.cos(r)-(p.y-c.y)*Math.sin(r);
      y=c.y+(p.x-c.x)*Math.sin(r)+(p.y-c.y)*Math.cos(r);
    }
    if (action==='mirrorX') x=2*c.x-x;
    if (action==='mirrorY') y=2*c.y-y;
    if (action==='row') y=c.y;
    if (action==='column') x=c.x;
    if (axis==='x') x=positions!.get(p)!;
    if (axis==='y') y=positions!.get(p)!;
    const id='edit:'+serial+':'+added.length;
    const stone=action==='resize' ? manualStone({x,y},size,id) : {...p,x,y,id,manual:true};
    if (stone.form && stone.form!=='round') {
      const current=p.angle??0;
      // All catalog outlines are symmetric across their local vertical axis.
      const degrees=action==='rotate'?current+angle:action==='mirrorX'?-current:action==='mirrorY'?180-current:current;
      stone.angle=((degrees%360)+360)%360;
    }
    if (action==='group' || (action==='copy' && selected.length>1)) stone.groupId=groupId;
    else if (action==='ungroup' || action==='copy') delete stone.groupId;
    else if (p.groupId) stone.groupId=p.groupId;
    if (action==='lock') stone.locked=true;
    if (action==='unlock' || action==='copy') delete stone.locked;
    const error=action==='unlock' || action==='ungroup' ? '' : blockedReason(shape,settings,[],stone);
    if (error) return fail(error);
    added.push(stone);
    edits.push({kind:'add',stone});
  }
  if (added.length && action!=='unlock' && action!=='ungroup') {
    const report=checkClearances([...remaining,...added],{stoneGap:settings.gap,holeGap:settings.gap,maxExamples:0});
    if (report.stone.violations || report.hole.violations) return fail('Taşlar birbirine fazla yaklaşıyor. Konum veya boyu değiştir.');
  }
  return {edits,added,error:''};
}
