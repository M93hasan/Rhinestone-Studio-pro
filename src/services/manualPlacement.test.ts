import { describe,it,expect } from 'vitest';
import { editPlacement } from './manualPlacement';
import { parseProject,serializeProject } from './projectFile';
import type { PlacementResult,PlacementSettings,ShapePreset,StoneSizeSpec } from '../types/studio';
const shape:ShapePreset={id:'square',name:'Kare',description:'',hasHoles:false,outer:[{x:0,y:0},{x:30,y:0},{x:30,y:30},{x:0,y:30}],holes:[],widthMm:30,heightMm:30};
const size:StoneSizeSpec={id:'a',ssCode:'A',label:'A',stoneDiameter:4,holeDiameter:4,colorHex:'#112233'};
const settings:PlacementSettings={shapeId:'square',selectedSizeIds:['a'],layoutMode:'grid',lineSizeId:'a',gap:0.4,edgeGap:0.8,gapBasis:'hole',seed:1,step:1.5};
const start:PlacementResult={stones:[],countsBySize:{a:0},totalStones:0,elapsedMs:0,isMockPreview:false,clearance:{checkedStones:0,stone:{requiredGap:.4,violations:0},hole:{requiredGap:.4,violations:0}},boundary:{stoneViolations:0,holeViolations:0}};
describe('Elle taş düzenleme',()=>{
 it('taş ekler, taşır, kaydeder ve siler',()=>{
  const added=editPlacement(start,shape,settings,{type:'add',point:{x:6,y:6},size});expect(added.totalStones).toBe(1);
  const moved=editPlacement(added,shape,settings,{type:'move',id:added.stones[0].id,point:{x:12,y:12}});expect(moved.stones[0]).toMatchObject({x:12,y:12});
  const restored=parseProject(serializeProject({shape,settings,catalog:[size],result:moved,rawDxfSource:null}));expect(restored.result.stones[0]).toMatchObject({x:12,y:12});
  expect(editPlacement(moved,shape,settings,{type:'remove',id:moved.stones[0].id}).totalStones).toBe(0);
 });
 it('çakışan veya şeklin dışında kalan taşı reddeder',()=>{
  const added=editPlacement(start,shape,settings,{type:'add',point:{x:6,y:6},size});
  expect(()=>editPlacement(added,shape,settings,{type:'add',point:{x:7,y:6},size})).toThrow();
  expect(()=>editPlacement(added,shape,settings,{type:'move',id:added.stones[0].id,point:{x:0,y:0}})).toThrow();
 });
});
