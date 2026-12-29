import { expect, it } from 'vitest';
import { LAYOUT_MODES, SHAPE_PRESETS, STONE_SIZE_CATALOG as catalog } from '../data/presets';
import { runPlacementAsync } from './realPlacement';
import { parseProject, serializeProject } from './projectFile';
import type { PlacementSettings } from '../types/studio';

const shape=SHAPE_PRESETS.find(s=>s.id==='ring')!;
const settings: PlacementSettings={shapeId:shape.id,layoutMode:'free-mix',selectedSizeIds:['ss10','ss16'],
  gap:0.4,edgeGap:0.4,step:1.5,seed:1,gapBasis:'stone',contourSizeId:'ss6',sizeRatios:{ss10:60,ss16:40}};
const sizes=catalog.filter(s=>['ss6','ss10','ss16'].includes(s.id));

it.each(LAYOUT_MODES.filter(m=>m.id!=='contour'))('adds a separate edge size to $id without mixing it into the fill',async({id})=>{
  const result=await runPlacementAsync(shape,sizes,{...settings,layoutMode:id},{optimizationLevel:'quick'});
  const edge=result.stones.filter(s=>s.id.startsWith('contour:'));
  expect(edge.length).toBeGreaterThan(0);
  expect(result.countsBySize.ss6).toBe(edge.length);
  expect(result.totalStones).toBeGreaterThan(edge.length);
  expect(result.valid).toBe(true);
  expect(result.clearance?.stone.violations).toBe(0);
});

it('restores contour-only sizes in a project and rejects invalid contour references',async()=>{
  const result=await runPlacementAsync(shape,sizes,settings,{optimizationLevel:'quick'});
  const data=serializeProject({shape,settings,result,catalog,rawDxfSource:null});
  const restored=parseProject(data);
  expect(restored.settings.selectedSizeIds).toEqual(['ss10','ss16']);
  expect(restored.result.stones.filter(s=>s.contour)).toHaveLength(result.countsBySize.ss6);
  expect(restored.settings.contourSizeId).toBe('ss6');
  expect(restored.result.countsBySize).toEqual(result.countsBySize);
  const invalid=JSON.parse(data);
  invalid.settings.contourSizeId='missing';
  expect(()=>parseProject(JSON.stringify(invalid))).toThrow();
});
