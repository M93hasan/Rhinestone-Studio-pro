import type { PlacedStone, StoneSizeSpec } from '../types/studio';

// Keep the complete edge row first. Test neighbouring cells again because
// inward offsets at sharp corners can extend beyond the reserved band.
export function combineContour(edge: PlacedStone[], fill: PlacedStone[], sizes: StoneSizeSpec[], gap:number) {
  const cell=Math.max(...sizes.map(s=>Math.max(s.stoneDiameter,s.holeDiameter)))+gap;
  const grid=new Map<string,PlacedStone[]>();
  const result:PlacedStone[]=[];
  for (const stone of [...edge,...fill]) {
    const x=Math.floor(stone.x/cell), y=Math.floor(stone.y/cell);
    let conflict=false;
    for (let i=x-1;i<=x+1 && !conflict;i++) for (let j=y-1;j<=y+1 && !conflict;j++) {
      conflict=grid.get(i+','+j)?.some(p=>Math.hypot(p.x-stone.x,p.y-stone.y)+1e-9 <
        gap+Math.max(p.holeDiameter+stone.holeDiameter,p.stoneDiameter+stone.stoneDiameter)/2) ?? false;
    }
    if (conflict) continue;
    const key=x+','+y;
    const bucket=grid.get(key);
    if (bucket) bucket.push(stone);
    else grid.set(key,[stone]);
    result.push(stone);
  }
  return result;
}
