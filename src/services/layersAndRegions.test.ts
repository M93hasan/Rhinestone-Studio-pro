import { parseProject, serializeProject } from './projectFile';
import { describe, expect, it } from 'vitest';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import {
  calculateRegionalLayersPlacement,
  clipPolygonToRect,
  type StudioRegionLayer,
} from './layersAndRegions';
import type { PlacementSettings } from '../types/studio';

describe('Gelişmiş katman ve bölge yönetimi', () => {
  it('çokgeni bölge dikdörtgenine kırpar', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    const clipped = clipPolygonToRect(square, { minX: 0, minY: 0, maxX: 50, maxY: 100 });
    expect(clipped.length).toBe(4);
    expect(Math.max(...clipped.map((p) => p.x))).toBe(50);
  });

  it('bölgelere ayrı taş/yerleşim atar, gizli bölgeyi dışlar ve kilitli bölge taşlarını kilitler', () => {
    const shape = SHAPE_PRESETS.find((s) => s.id === 'heart')!;
    const settings: PlacementSettings = {
      shapeId: 'heart',
      selectedSizeIds: ['ss10', 'ss16'],
      layoutMode: 'grid',
      gap: 0.4,
      edgeGap: 0.8,
      gapBasis: 'stone',
      step: 1.5,
      seed: 1,
    };
    const regions: StudioRegionLayer[] = [
      {
        id: 'reg-1',
        name: 'Üst Bölge',
        visible: true,
        locked: true,
        boundsPct: { x0: 0, y0: 0, x1: 100, y1: 50 },
        layoutMode: 'grid',
        selectedSizeIds: ['ss16'],
      },
      {
        id: 'reg-2',
        name: 'Alt Bölge',
        visible: true,
        locked: false,
        boundsPct: { x0: 0, y0: 50, x1: 100, y1: 100 },
        layoutMode: 'honeycomb',
        selectedSizeIds: ['ss10'],
      },
      {
        id: 'reg-3',
        name: 'Gizli Bölge',
        visible: false,
        locked: false,
        boundsPct: { x0: 0, y0: 0, x1: 100, y1: 100 },
        layoutMode: 'grid',
        selectedSizeIds: ['ss6'],
      },
    ];

    const result = calculateRegionalLayersPlacement(shape, regions, STONE_SIZE_CATALOG, settings);
    expect(result.totalStones).toBeGreaterThan(0);
    expect(result.clearance?.stone.violations).toBe(0);
    expect(result.stones.some((s) => s.id.startsWith('reg-1:') && s.locked)).toBe(true);
    expect(result.stones.some((s) => s.id.startsWith('reg-2:') && !s.locked)).toBe(true);
    expect(result.stones.some((s) => s.id.startsWith('reg-3:'))).toBe(false);
    const saved=serializeProject({shape,regions,settings:{...settings,selectedSizeIds:['ss10']},catalog:STONE_SIZE_CATALOG,result,rawDxfSource:null});
    const restored=parseProject(saved);
    expect(restored.regions).toEqual(regions);
    expect(restored.result.stones.some(s=>s.sizeId==='ss16' && s.locked)).toBe(true);
    expect(()=>parseProject(saved.replace('"x0":0','"x0":-1'))).toThrow();
  });
});

it('places a locked right region entirely on a detached second piece',()=>{
  const square=(x:number)=>[{x,y:0},{x:x+30,y:0},{x:x+30,y:30},{x,y:30}];
  const shape={...SHAPE_PRESETS[0],isOpen:false,outer:square(0),holes:[],widthMm:80,heightMm:30,
    extraComponents:[{outer:square(50),holes:[]}]};
  const region:StudioRegionLayer={id:'r',name:'Right',visible:true,locked:true,
    boundsPct:{x0:50,x1:100,y0:0,y1:100},layoutMode:'grid',selectedSizeIds:['ss10']};
  const result=calculateRegionalLayersPlacement(shape,[region],STONE_SIZE_CATALOG,
    {shapeId:shape.id,layoutMode:'grid',selectedSizeIds:['ss10'],gap:.4,edgeGap:.8,gapBasis:'hole',step:1,seed:1});
  expect(result.totalStones).toBeGreaterThan(0);
  expect(result.stones.every(s=>s.locked && s.x>=50)).toBe(true);
});
