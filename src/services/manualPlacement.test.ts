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

it('migrates saved laser sizes to the measured diameter without changing the source', () => {
  const legacy = {...catalog[0],stoneDiameter:3.15,holeDiameter:3.6};
  localStorage.setItem('rhinestone-stone-catalog-v1',JSON.stringify([legacy]));
  const item=loadStoneCatalog().find(s=>s.id===legacy.id)!;
  expect(item.holeDiameter).toBe(3.15);
  expect(exportCutSvg([manualStone(first,item,'x')])).toContain('r="1.575"');
  localStorage.clear();
});
