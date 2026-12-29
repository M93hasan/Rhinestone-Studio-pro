import {orientedProfile} from '../../engine/stone-profile.mjs';
import type {Point2D, PlacedStone} from '../types/studio';

export function containsPoint(path:Point2D[],p:Point2D) {
  let inside=false;
  for (let i=0,j=path.length-1;i<path.length;j=i++) {
    const a=path[i],b=path[j];
    if ((a.y>p.y)!==(b.y>p.y) && p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x) inside=!inside;
  }
  return inside;
}

// Preserve the two outside edges. Equal gaps are measured between projected
// outlines rather than centre points, so different stone widths can be mixed.
export function distribute(selected:PlacedStone[],axis:'x'|'y') {
  const sorted=selected.map(stone=>{
    const radius=stone.stoneDiameter/2;
    const coords=stone.form && stone.form!=='round'
      ? orientedProfile(stone).points.map(p=>p[axis]) : [-radius,radius];
    return {stone,min:Math.min(...coords),max:Math.max(...coords)};
  }).sort((a,b)=>a.stone[axis]-b.stone[axis]);
  const first=sorted[0],last=sorted.at(-1)!;
  const start=first.stone[axis]+first.min;
  const end=last.stone[axis]+last.max;
  const gap=(end-start-sorted.reduce((n,p)=>n+p.max-p.min,0))/(sorted.length-1);
  let edge=start;
  const positions=new Map<PlacedStone,number>();
  for(const {stone,min,max} of sorted){
    positions.set(stone,edge-min);
    edge+=max-min+gap;
  }
  return positions;
}
