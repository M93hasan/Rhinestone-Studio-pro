import { expect, it } from 'vitest';
import { STONE_SIZE_CATALOG } from '../data/presets';
import type { PlacedStone, PlacementSettings, ShapePreset } from '../types/studio';
import { brushStroke, type BrushArgs } from './brush';
import { formSizes } from './forms';
import { composeEdits, manualStone } from './manualPlacement';
import { buildPlacementResultFromStones } from './placementMetrics';

const rect = (x: number, y: number, w: number, h: number) =>
  [{x,y}, {x:x+w,y}, {x:x+w,y:y+h}, {x,y:y+h}];
const shape: ShapePreset = {
  id:'test', name:'Test', description:'', widthMm:60, heightMm:40,
  hasHoles:true, outer:rect(0,0,60,40), holes:[rect(20,20,12,12)],
};
const size = STONE_SIZE_CATALOG.find(s=>s.id==='ss6')!;
const square = formSizes.find(s=>s.id==='form-square-3')!;
const settings: PlacementSettings = {
  shapeId:shape.id, layoutMode:'grid', selectedSizeIds:[size.id, square.id],
  gap:0.4, gapBasis:'stone', edgeGap:0.5, step:1, seed:7,
};
const sizes = [size,square];
function stone(x:number, y:number, options:Partial<PlacedStone>={}):PlacedStone {
  return {...manualStone({x,y},size,'p'+x+','+y), manual:false, ...options};
}
const protectedStones = [
  stone(10,10,{locked:true}), stone(15,10,{groupId:'group'}), stone(20,10,{contour:true}),
  stone(25,16),
];
const path = [{x:5,y:10},{x:50,y:10}];
const stroke: BrushArgs = {shape, settings, path, size, radius:4, strength:100, serial:1, mode:'dense', stones:protectedStones};

function replay(arg: BrushArgs) {
  const base = buildPlacementResultFromStones({shape, settings, sizes, stones:arg.stones, elapsedMs:0});
  const edits = brushStroke(arg);
  expect(brushStroke(arg)).toEqual(edits);
  const history = [edits];
  const at = (cursor: number) => composeEdits(base, history.slice(0, cursor).flat(), sizes, shape, settings);
  const after = at(1);
  expect(after.valid).toBe(true);
  expect(at(0)).toBe(base);
  expect(at(1).stones).toEqual(after.stones);
  return after.stones;
}

it('densifies a continuous drag and leaves locked, grouped, contour and distant stones intact',()=>{
  const result = replay(stroke);
  expect(result).toEqual(expect.arrayContaining(protectedStones));
  expect(result.some(s=>s.x>25 && s.x<40)).toBe(true);
  expect(result.filter(s=>s.manual).every(s=>Math.abs(s.y-10)<=4 && s.sizeId===size.id)).toBe(true);
  expect(brushStroke({...stroke,strength:10}).length).toBeLessThan(result.length-protectedStones.length);
});

it('accepts a single dab and obeys edge, cutout, clearance and stone-count limits',()=>{
  const dab: BrushArgs = {...stroke, path:[{x:40,y:20}], size:square, radius:1};
  expect(brushStroke(dab)).toMatchObject([{kind:'add',stone:{x:40,y:20,form:'square'}}]);
  expect(brushStroke({...dab,path:[{x:26,y:26}]})).toEqual([]);
  expect(brushStroke({...dab,path:[{x:0,y:4}]})).toEqual([]);
  expect(brushStroke({...dab,path:[{x:10,y:10}]})).toEqual([]);
  expect(brushStroke({...dab,stones:Array(20000).fill(protectedStones[0])})).toEqual([]);
  const acrossHole = replay({...stroke,path:[{x:-2,y:25},{x:65,y:25}]});
  expect(acrossHole.some(p=>p.x>34 && p.y>20)).toBe(true);
  expect(acrossHole.every(p=>p.x<20 || p.x>32 || p.y<20)).toBe(true);
});

it('thins a precise fraction only once even when the stroke doubles back',()=>{
  const movable = [30,35,40,45].map(x=>stone(x,10));
  const arg: BrushArgs = {...stroke, mode:'thin', path:[...path,path[0]], stones:[...protectedStones,...movable]};
  const half = replay({...arg,strength:50});
  expect(half).toHaveLength(protectedStones.length+2);
  expect(half).toEqual(expect.arrayContaining(protectedStones));
  expect(replay(arg)).toEqual(protectedStones);
});

it('scatters within the stroke, preserving orientation, stone sizes and count',()=>{
  const tilted = {...manualStone({x:36,y:10},square,'tilted'),manual:false,angle:37};
  const original = [...protectedStones,tilted,stone(43,10)];
  const result = replay({...stroke,mode:'scatter',stones:original});
  expect(result).toHaveLength(original.length);
  expect(result).toEqual(expect.arrayContaining(protectedStones));
  const moved = result.find(s=>s.form==='square')!;
  expect(moved).toMatchObject({sizeId:square.id,angle:37,manual:true});
  expect(Math.abs(moved.y-10)).toBeLessThanOrEqual(4);
  expect([moved.x,moved.y]).not.toEqual([tilted.x,tilted.y]);
  expect(tilted).toMatchObject({x:36,y:10,manual:false});
});

it('ignores empty, invalid and open-path strokes',()=>{
  expect(brushStroke({...stroke,path:[]})).toEqual([]);
  expect(brushStroke({...stroke,radius:0})).toEqual([]);
  expect(brushStroke({...stroke,path:[{x:NaN,y:1}]})).toEqual([]);
  expect(brushStroke({...stroke,shape:{...shape,isOpen:true}})).toEqual([]);
});

it('protects a native contour while recognizing additional closed components',()=>{
  const outline: BrushArgs = {...stroke, settings:{...settings,layoutMode:'contour'},stones:[stone(22,10)]};
  expect(brushStroke({...outline,mode:'thin'})).toEqual([]);
  expect(brushStroke({...outline,mode:'scatter'})).toEqual([]);
  const extra = {...shape,extraComponents:[{outer:rect(75,0,15,15),holes:[]}]};
  const dab = {...stroke,shape:extra,radius:1,path:[{x:82,y:7}]};
  expect(brushStroke(dab)).toHaveLength(1);
  expect(brushStroke({...dab,path:[{x:68,y:7}]})).toEqual([]);
});
