import { expect, it } from 'vitest';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG as catalog } from '../data/presets';
import { blockedReason, composeEdits, manualStone, stoneAt } from './manualPlacement';
import { parseProject, serializeProject } from './projectFile';
import { calculatePlacement } from './realPlacement';
import { loadStoneCatalog } from './stoneCatalog';
import { exportCutSvg } from '../../engine/svg-export.mjs';
import type { PlacementSettings } from '../types/studio';

const shape = SHAPE_PRESETS.find(s => s.id === 'heart')!;
const settings: PlacementSettings = { shapeId:'heart', layoutMode:'grid', selectedSizeIds:['ss20'],
  lineSizeId:'ss20', gap:0.4, gapBasis:'stone', edgeGap:0.2, step:1, seed:1, spreadLarge:true };
const base = calculatePlacement(shape, catalog.filter(s => s.id === 'ss20'), settings);
const first = base.stones[0];
const small = manualStone(first, catalog.find(s => s.id === 'ss6')!, 'manual:1');

it('rejects overlaps and outside points, then replaces just one stone after deletion', () => {
  expect(stoneAt(base.stones, first)).toBe(first);
  expect(blockedReason(shape, settings, base.stones, small)).toBeTruthy();
  expect(blockedReason(shape, settings, [], {...small,x:-10})).toBeTruthy();
  expect(blockedReason(shape, settings, base.stones.slice(1), small)).toBe('');
  const result = composeEdits(base, [{kind:'erase',stone:first},{kind:'add',stone:small}], catalog, shape, settings);
  expect(result.stones).toEqual([...base.stones.slice(1), small]);
  expect(result.valid).toBe(true);
  const loaded = parseProject(serializeProject({shape,settings,result,catalog,rawDxfSource:null}));
  expect(loaded.settings.selectedSizeIds).toEqual(['ss20']);
  expect(loaded.result.countsBySize.ss6).toBe(1);
  expect(loaded.result.stones.at(-1)).toMatchObject({manual:true, sizeId:'ss6'});
  expect(loaded.settings.spreadLarge).toBe(true);
});

it('preserves a separately calibrated hole diameter through storage and export', () => {
  const legacy = {...catalog[0],stoneDiameter:3.15,holeDiameter:3.6};
  localStorage.setItem('rhinestone-stone-catalog-v1',JSON.stringify([legacy]));
  const item=loadStoneCatalog().find(s=>s.id===legacy.id)!;
  expect(item.stoneDiameter).toBe(3.15);
  expect(item.holeDiameter).toBe(3.6);
  expect(exportCutSvg([manualStone(first,item,'x')])).toContain('r="1.8"');
  localStorage.clear();
});

it('moves, resizes and copies selections atomically, rejecting collisions and boundary violations', async()=>{
  const {transformSelection}=await import('./selection');
  const size=catalog[0];
  const selected=base.stones.slice(0,3);
  const transform=(action:Parameters<typeof transformSelection>[5],x=0)=>
    transformSelection(base.stones,selected,shape,settings,size,action,1,{x,y:0});
  expect(transform('copy').edits).toEqual([]);
  expect(transform('move',-100).edits).toEqual([]);
  expect(transform('delete').edits).toHaveLength(3);
  const batch=transform('resize');
  expect(batch.edits).toHaveLength(6);
  const result=composeEdits(base,batch.edits,catalog,shape,settings);
  expect(result.totalStones).toBe(base.totalStones);
  expect(result.valid).toBe(true);
  expect(result.countsBySize[size.id]).toBe(3);
});

it('persists group locks and the scatter setting in the project',async()=>{
  const {transformSelection}=await import('./selection');
  const options={...settings,dispersion:60};
  const group=transformSelection(base.stones,base.stones.slice(0,2),shape,options,catalog[0],'group',1);
  const grouped=composeEdits(base,group.edits,catalog,shape,options);
  const lock=transformSelection(grouped.stones,grouped.stones.slice(-2),shape,options,catalog[0],'lock',2);
  const result=composeEdits(base,[...group.edits,...lock.edits],catalog,shape,options);
  const loaded=parseProject(serializeProject({shape,settings:options,result,catalog,rawDxfSource:null}));
  expect(loaded.settings.dispersion).toBe(60);
  const pinned=loaded.result.stones.filter(p=>p.locked);
  expect(pinned).toHaveLength(2);
  expect(pinned[0].groupId).toBeTruthy();
  expect(pinned[1].groupId).toBe(pinned[0].groupId);
  expect(transformSelection(loaded.result.stones,pinned,shape,options,catalog[0],'delete',3).edits).toEqual([]);
});
