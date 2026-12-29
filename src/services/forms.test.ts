import {it,expect} from 'vitest';
import parseString from 'dxf/lib/parseString';
import {formSizes,stoneArea} from './forms';
import {validStoneSize} from './stoneCatalog';
import {buildCutDxfExport} from './dxfExport';
import {prepareCutDxfExport} from '../../worker/cutExport';
import {manualStone} from './manualPlacement';
import {parseProject,serializeProject} from './projectFile';
import {runPlacementAsync} from './realPlacement';
import {SHAPE_PRESETS} from '../data/presets';

it('exports each non-round profile as a closed, dimensioned laser path on client and Worker',()=>{
  const stones=formSizes.map((s,i)=>manualStone({x:20*i,y:20},s,String(i)));
  const {dxfText}=buildCutDxfExport(stones,'kesim',{heightMm:40});
  expect(prepareCutDxfExport(stones,0.4,40)).toBe(dxfText);
  const {entities}=parseString(dxfText) as {entities:{closed:boolean;type:string;vertices:{x:number;y:number}[]}[]};
  expect(entities).toHaveLength(stones.length);
  entities.forEach(({type,closed,vertices},i)=>{
    expect(type).toBe('LWPOLYLINE');
    expect(closed).toBe(true);
    for(const axis of ['x','y'] as const){
      const values=vertices.map(p=>p[axis]);
      expect(Math.max(...values)-Math.min(...values)).toBeCloseTo((axis==='x'?stones[i].width:stones[i].height)!,5);
    }
  });
  expect(validStoneSize({...formSizes[0],width:99})).toBe(false);
  expect(()=>prepareCutDxfExport([{...stones[0],width:99}],0.4,40)).toThrow();
});
it('keeps a square fill and triangular contour through save and reload',async()=>{
  const shape=SHAPE_PRESETS.find(s=>s.id==='heart')!;
  const catalog=formSizes.filter(s=>['form-square-4','form-triangle-3'].includes(s.id));
  const settings={shapeId:shape.id,layoutMode:'grid',selectedSizeIds:[catalog[0].id],contourSizeId:catalog[1].id,
    gap:0.4,edgeGap:0.4,step:1.5,seed:1,gapBasis:'stone'} as const;
  const config={...settings,selectedSizeIds:[...settings.selectedSizeIds]};
  const result=await runPlacementAsync(shape,catalog,config);
  const saved=parseProject(serializeProject({shape,catalog,result,settings:config,rawDxfSource:null}));
  expect(saved.result.stones.some(s=>s.contour && s.form==='triangle')).toBe(true);
  expect(saved.result.stones.some(s=>!s.contour && s.form==='square')).toBe(true);
  expect(stoneArea(catalog[0])).toBe(16);
  expect(saved.result.valid).toBe(true);
});
