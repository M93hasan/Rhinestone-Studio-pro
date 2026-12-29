import {describe,it,expect} from 'vitest';
import parseString from 'dxf/lib/parseString';
import {formSizes} from './forms';
import {containsPoint} from './editGeometry';
import {transformSelection} from './selection';
import {manualStone,stoneAt} from './manualPlacement';
import {buildCutDxfExport} from './dxfExport';
import {buildPlacementResultFromStones} from './placementMetrics';
import {parseProject,serializeProject} from './projectFile';
import {prepareCutDxfExport} from '../../worker/cutExport';
import {calculatePlacement} from './realPlacement';
import type {PlacementSettings,ShapePreset} from '../types/studio';

const size=formSizes.find(s=>s.id==='form-rectangle-4')!;
const shape:ShapePreset={id:'custom-svg',name:'Test',description:'',hasHoles:false,widthMm:60,heightMm:40,
  outer:[{x:0,y:0},{x:60,y:0},{x:60,y:40},{x:0,y:40}],holes:[]};
const settings:PlacementSettings={layoutMode:'grid',shapeId:shape.id,selectedSizeIds:[size.id],gap:.4,edgeGap:0,step:1,seed:1,gapBasis:'stone'};
const first=manualStone({x:10,y:20},size,'a');
const turn=transformSelection([first],[first],shape,settings,size,'rotate',1).added[0];

describe('Tuval düzenleme',()=>{
  it('döndürülmüş dikdörtgenin seçim alanını ve kesim yönünü korur',()=>{
    expect(stoneAt([turn],{x:13,y:20})).toBe(turn);
    expect(stoneAt([turn],{x:10,y:23})).toBeUndefined();
    const result=buildPlacementResultFromStones({shape,settings,sizes:[size],stones:[turn],elapsedMs:0});
    const text=serializeProject({shape,settings,catalog:[size],result,rawDxfSource:null});
    const {stones}=parseProject(text).result;
    expect(stones[0].angle).toBe(90);
    const {dxfText}=buildCutDxfExport(stones,'Test',{heightMm:40});
    expect(dxfText).toBe(prepareCutDxfExport(stones,.4,40));
    const {entities}=parseString(dxfText) as {entities:{vertices:{x:number;y:number}[]}[]};
    expect(entities[0].vertices.map(p=>p.x).sort((a,b)=>a-b)).toEqual([6,6,14,14]);
    expect(()=>parseProject(text.replace('"angle":90','"angle":999'))).toThrow();
  });
  it('seçilenlerin kenarları arasında eşit boşluk bırakır',()=>{
    const selected=[first,{...turn,x:22,id:'b'},{...turn,x:50,id:'c'}];
    const row=transformSelection(selected,selected,shape,settings,size,'spaceX',2);
    expect(row.added.map(s=>s.x)).toEqual([10,29,50]);
    const locked=[first,{...turn,x:24,locked:true,id:'locked'}];
    expect(transformSelection(locked,locked,shape,settings,size,'row',3).edits).toEqual([]);
  });
  it('içbükey kementin dışında kalan noktayı seçmez',()=>{
    const lasso=[{x:0,y:0},{x:10,y:0},{x:5,y:5},{x:10,y:10},{x:0,y:10}];
    expect(containsPoint(lasso,{x:2,y:4})).toBe(true);
    expect(containsPoint(lasso,{x:8,y:5})).toBe(false);
  });
  it('kenar ve iç dolgu modunda konturu ayırır',()=>{
    const config={...settings,layoutMode:'border-fill' as const,borderFillType:'grid' as const};
    const result=calculatePlacement(shape,[size],config);
    expect(result.stones.some(s=>s.contour)).toBe(true);
    expect(result.stones.some(s=>!s.contour)).toBe(true);
  });
});
