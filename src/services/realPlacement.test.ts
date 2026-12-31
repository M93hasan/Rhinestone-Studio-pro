import { describe, expect, it } from 'vitest';
import { placeStones } from '../../engine/placement.mjs';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import { calculatePlacement } from './realPlacement';
import { importSvgShape } from './svgImport';
import type { PlacementSettings } from '../types/studio';

const settings: PlacementSettings = {
  shapeId: 'ring', selectedSizeIds: ['ss6', 'ss10', 'ss16'], layoutMode: 'free-mix',
  gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', step: 1.5, seed: 1,
};
describe('Gerçek motor bağlantısı', () => {
  it('yoğunluğu azaltırken çapları ve aralıkları korur, aynı değerle aynı sonuç üretilir', () => {
    const shape = SHAPE_PRESETS.find(s => s.id === 'heart')!;
    const sizes = STONE_SIZE_CATALOG.filter(s => ['ss6', 'ss10', 'ss16'].includes(s.id));
    const full = calculatePlacement(shape, sizes, { ...settings, density: 100 });
    const sparse = calculatePlacement(shape, sizes, { ...settings, density: 50 });
    const again = calculatePlacement(shape, sizes, { ...settings, density: 50 });
    expect(sparse.totalStones).toBeGreaterThan(0);
    expect(sparse.totalStones).toBeLessThan(full.totalStones);
    expect(sparse.stones).toEqual(again.stones);
    expect(sparse.clearance?.stone.violations).toBe(0);
    expect(sparse.clearance?.hole.violations).toBe(0);
    expect(sparse.boundary?.holeViolations).toBe(0);
    for (const stone of sparse.stones) expect(sizes.find(s => s.id === stone.sizeId)).toMatchObject({ stoneDiameter: stone.stoneDiameter, holeDiameter: stone.holeDiameter });
  });
  it('çizgi ofsetini iki yana uygular ve taş aralığını korur', () => {
    const shape = { id: 'test-line', name: 'Çizgi', description: '', hasHoles: false, outer: [{x: 0, y: 0}, {x: 40, y: 0}], holes: [], widthMm: 40, heightMm: 1, isOpen: true };
    const sizes = STONE_SIZE_CATALOG.filter(s => s.id === 'ss10');
    const positive = calculatePlacement(shape, sizes, { ...settings, selectedSizeIds: ['ss10'], layoutMode: 'line', lineSizeId: 'ss10', lineOffset: 2 });
    const negative = calculatePlacement(shape, sizes, { ...settings, selectedSizeIds: ['ss10'], layoutMode: 'line', lineSizeId: 'ss10', lineOffset: -2 });
    expect(positive.stones.length).toBeGreaterThan(0);
    expect(positive.stones.every(s => s.y === 2)).toBe(true);
    expect(negative.stones.every(s => s.y === -2)).toBe(true);
    expect(positive.clearance?.hole.violations).toBe(0);
  });
  it('sıklık ayarını ızgara ve çizgi modlarında da uygular', () => {
    const shape = SHAPE_PRESETS.find(s => s.id === 'heart')!;
    const sizes = STONE_SIZE_CATALOG.filter(s => s.id === 'ss10');
    for (const layoutMode of ['grid', 'line'] as const) {
      const full = calculatePlacement(shape, sizes, { ...settings, layoutMode, lineSizeId: 'ss10', density: 100 });
      const sparse = calculatePlacement(shape, sizes, { ...settings, layoutMode, lineSizeId: 'ss10', density: 50 });
      expect(sparse.totalStones).toBeLessThan(full.totalStones);
      expect(sparse.clearance?.hole.violations).toBe(0);
    }
  });
  it('dalga, zikzak, mozaik, kademeli halka, bölgesel ve çok sıralı çizgi modlarını ihlalsiz çalıştırır', () => {
    const shape = SHAPE_PRESETS.find((s) => s.id === 'heart')!;
    const openLine = SHAPE_PRESETS.find((s) => s.id === 'open-line')!;
    const sizes = STONE_SIZE_CATALOG.filter((s) => ['ss6', 'ss10', 'ss16'].includes(s.id));
    for (const layoutMode of ['wave-rows', 'zigzag-rows', 'mosaic', 'stepped-rings', 'regional', 'multi-line'] as const) {
      const result = calculatePlacement(shape, sizes, {
        ...settings,
        layoutMode,
        lineSizeId: 'ss10',
        density: 100,
        waveAmplitude: 2.5,
        waveLength: 18,
        multiLineRows: 3,
        regionAxis: 'vertical',
        regionSplit: 50,
        regionFirst: 'grid',
        regionSecond: 'natural-mixed',
      });
      expect(result.totalStones, layoutMode).toBeGreaterThan(0);
      expect(result.clearance?.stone.violations, layoutMode).toBe(0);
      expect(result.clearance?.hole.violations, layoutMode).toBe(0);
      if (layoutMode !== 'multi-line') {
        expect(result.boundary?.stoneViolations, layoutMode).toBe(0);
        expect(result.boundary?.holeViolations, layoutMode).toBe(0);
      }
    }
    const openMulti = calculatePlacement(openLine, sizes, {
      ...settings,
      layoutMode: 'multi-line',
      lineSizeId: 'ss10',
      multiLineRows: 3,
      doubleLineOffset: 1,
      doubleLineSide: 'both',
      density: 100,
    });
    expect(openMulti.totalStones).toBeGreaterThan(20);
    expect(openMulti.clearance?.hole.violations).toBe(0);
    expect(openMulti.boundary).toBeUndefined();
  });
  it('ayrı SVG parçalarının her ikisine de yerleşim yapar', () => {
    const shape=importSvgShape('<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100"><rect width="20" height="20"/><rect x="60" width="20" height="20"/></svg>');
    const sizes=STONE_SIZE_CATALOG.filter(s=>s.id==='ss10');
    for (const layoutMode of ['free-mix','grid','honeycomb','line'] as const) {
      const result=calculatePlacement(shape,sizes,{...settings,layoutMode});
      expect(result.stones.some(s=>s.x<20)).toBe(true);
      expect(result.stones.some(s=>s.x>60)).toBe(true);
      expect(result.clearance?.hole.violations).toBe(0);
    }
  });
  it('delikli şekil için motorun taşlarını ve taş boyu sayılarını aktarır', () => {
    const shape = SHAPE_PRESETS.find(s => s.id === 'ring')!;
    const sizes = STONE_SIZE_CATALOG.filter(s => settings.selectedSizeIds.includes(s.id));
    const expected = placeStones({outer: shape.outer, holes: shape.holes, sizes,
      gap: settings.gap, edgeGap: settings.edgeGap, gapBasis: settings.gapBasis, step: settings.step, seed: settings.seed});
    const result = calculatePlacement(shape, sizes, settings);
    expect(result.isMockPreview).toBe(false);
    expect(result.totalStones).toBeGreaterThan(0);
    expect(result.totalStones).toBe(expected.length);
    expect(result.stones.map(s => [s.x, s.y, s.sizeId])).toEqual(expected.map(s => [s.x, s.y, s.id]));
    expect(Object.values(result.countsBySize).reduce((sum, n) => sum + n, 0)).toBe(expected.length);
    expect(result.warningMessage).toMatch(/gerçek taş çapları/);
    expect(result.clearance?.hole.violations).toBe(0);
    expect(result.clearance?.checkedStones).toBe(result.totalStones);
  });

  it('delik daha büyükse iki aralığı da korur', () => {
    const shape = SHAPE_PRESETS.find(s => s.id === 'heart')!;
    const sizes = [{...STONE_SIZE_CATALOG[0], stoneDiameter:2, holeDiameter:4}];
    const result = calculatePlacement(shape, sizes, {...settings, gapBasis:'stone', step:1});
    expect(result.clearance?.stone.violations).toBe(0);
    expect(result.totalStones).toBeGreaterThan(0);
    expect(result.clearance!.hole.violations).toBe(0);
  });

  it('açık çizgiyi tek seçilen taş boyuyla doldurur', () => {
    const shape = SHAPE_PRESETS.find(s => s.id === 'open-line')!;
    const result = calculatePlacement(shape, STONE_SIZE_CATALOG.filter(s => ['ss6', 'ss10', 'ss16'].includes(s.id)),
      {...settings, layoutMode:'line', lineSizeId:'ss10', gapBasis:'stone'});
    expect(result.totalStones).toBeGreaterThan(0);
    expect(result.stones.every(s => s.sizeId === 'ss10')).toBe(true);
    expect(result.clearance?.stone.violations).toBe(0);
  });

  it('kapalı şekilde dış ve iç çizgiyi izler ve taşları çakıştırmaz', () => {
    const shape = SHAPE_PRESETS.find(s => s.id === 'ring')!;
    const result = calculatePlacement(shape, STONE_SIZE_CATALOG.filter(s => ['ss6', 'ss10', 'ss16'].includes(s.id)),
      {...settings, layoutMode:'line', lineSizeId:'ss10', gapBasis:'stone'});
    const distances = result.stones.map(s => Math.hypot(s.x-42,s.y-42));
    expect(distances.some(d => d < 20)).toBe(true);
    expect(distances.some(d => d > 38)).toBe(true);
    expect(result.clearance?.stone.violations).toBe(0);
  });

  it('düzenli ızgara ve bal peteği modlarını tek boyla ve delik korumasıyla hesaplar', () => {
    const shape = SHAPE_PRESETS.find(s => s.id === 'ring')!;
    const gridResult = calculatePlacement(shape, STONE_SIZE_CATALOG.filter(s => ['ss6', 'ss10', 'ss16'].includes(s.id)),
      {...settings, layoutMode:'grid', lineSizeId:'ss10', gapBasis:'stone'});
    const hexResult = calculatePlacement(shape, STONE_SIZE_CATALOG.filter(s => ['ss6', 'ss10', 'ss16'].includes(s.id)),
      {...settings, layoutMode:'honeycomb', lineSizeId:'ss10', gapBasis:'stone'});
    expect(gridResult.totalStones).toBeGreaterThan(0);
    expect(hexResult.totalStones).toBeGreaterThan(gridResult.totalStones);
    expect(gridResult.stones.every(s => s.sizeId === 'ss10')).toBe(true);
    expect(hexResult.stones.every(s => s.sizeId === 'ss10')).toBe(true);
    expect(gridResult.clearance?.stone.violations).toBe(0);
    expect(hexResult.clearance?.stone.violations).toBe(0);
  });

  it('çizgi takibi modunda çoklu açık çizgilere ve detay konturlarına taş yerleştirir', () => {
    const shape = importSvgShape(
      `<svg xmlns="http://www.w3.org/2000/svg" width="80mm" height="60mm" viewBox="0 0 80 60">
        <rect x="0" y="0" width="80" height="60" fill="#fff" stroke="#000"/>
        <rect x="20" y="15" width="40" height="30" fill="none" stroke="#0f766e"/>
        <line x1="10" y1="30" x2="70" y2="30" stroke="#b45309"/>
      </svg>`,
    );
    const result = calculatePlacement(shape, STONE_SIZE_CATALOG.filter(s => ['ss6', 'ss10', 'ss16'].includes(s.id)), {
      ...settings,
      layoutMode: 'line',
      lineSizeId: 'ss10',
      gapBasis: 'hole',
    });
    expect(result.totalStones).toBeGreaterThan(20);
    // Orta çizgi (y≈30) boyunca taşlar yerleşmiş olmalı
    expect(result.stones.some((s) => Math.abs(s.y - 30) < 0.2 && s.x > 25 && s.x < 55)).toBe(true);
    expect(result.clearance?.hole.violations).toBe(0);
  });

  it('sınır takibi (contour) modunda dış hat ve iç boşluk kenar paylarını ihlalsiz korur', () => {
    const shape = SHAPE_PRESETS.find((s) => s.id === 'ring')!;
    const result = calculatePlacement(shape, STONE_SIZE_CATALOG.filter(s => ['ss6', 'ss10', 'ss16'].includes(s.id)), {
      ...settings,
      layoutMode: 'contour',
      lineSizeId: 'ss10',
      gapBasis: 'hole',
    });
    expect(result.totalStones).toBeGreaterThan(30);
    expect(result.stones.every((s) => s.sizeId === 'ss10')).toBe(true);
    expect(result.clearance?.stone.violations).toBe(0);
    expect(result.clearance?.hole.violations).toBe(0);
    expect(result.boundary?.stoneViolations).toBe(0);
    expect(result.boundary?.holeViolations).toBe(0);
  });

  it('iç boşluklu SVG şeklinin tüm kapalı dizim modlarında taş/delik aralığı ve sınır ihlali sıfırdır', () => {
    const shape = importSvgShape(
      `<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="60mm" viewBox="0 0 60 60">
        <path fill-rule="evenodd" d="M 0 0 H 60 V 60 H 0 Z M 22 22 H 38 V 38 H 22 Z" />
      </svg>`,
      'delikli-60mm.svg',
    );
    expect(shape.widthMm).toBeCloseTo(60, 4);
    expect(shape.heightMm).toBeCloseTo(60, 4);
    const sizes = STONE_SIZE_CATALOG.filter((s) => ['ss16', 'ss10', 'ss6'].includes(s.id));
    for (const layoutMode of ['free-mix', 'contour', 'grid', 'honeycomb'] as const) {
      const result = calculatePlacement(shape, sizes, {
        ...settings,
        layoutMode,
        lineSizeId: 'ss10',
        gap: 0.4,
        edgeGap: 0.8,
        gapBasis: 'hole',
      });
      expect(result.totalStones).toBeGreaterThan(0);
      expect(result.clearance?.stone.violations).toBe(0);
      expect(result.clearance?.hole.violations).toBe(0);
      expect(result.boundary?.stoneViolations).toBe(0);
      expect(result.boundary?.holeViolations).toBe(0);
    }
  });

  it('tüm yeni kapalı yerleşim türlerini kare, kalp, yıldız ve iç boşluklu şekillerde 0.4 ve 1.2 mm aralıkla ihlalsiz hesaplar', () => {
    const squareShape = importSvgShape(
      '<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="60mm" viewBox="0 0 60 60"><rect width="60" height="60"/></svg>',
      'kare-60mm.svg',
    );
    const shapes = [
      squareShape,
      SHAPE_PRESETS.find((s) => s.id === 'heart')!,
      SHAPE_PRESETS.find((s) => s.id === 'star')!,
      SHAPE_PRESETS.find((s) => s.id === 'ring')!,
    ];
    const mixedSizes = STONE_SIZE_CATALOG.filter((s) => ['ss16', 'ss10', 'ss6'].includes(s.id));
    const singleSize = STONE_SIZE_CATALOG.filter((s) => s.id === 'ss10');
    const lookup = new Map(STONE_SIZE_CATALOG.map((s) => [s.id, s]));

    const closedModes = [
      'free-mix',
      'density-gradient',
      'size-gradient',
      'diagonal-rows',
      'border-fill',
      'circular',
      'spiral',
      'radial-outward',
    ] as const;

    for (const layoutMode of closedModes) {
      for (const gap of [0.4, 1.2]) {
        for (const shape of shapes) {
          for (const activeSizes of [mixedSizes, singleSize]) {
            const result = calculatePlacement(shape, activeSizes, {
              ...settings,
              shapeId: shape.id,
              layoutMode,
              lineSizeId: 'ss10',
              borderSizeId: 'ss16',
              fillSizeId: 'ss10',
              borderFillType: 'honeycomb',
              gap,
              edgeGap: 0.8,
              gapBasis: 'hole',
              density: 65,
              startDensity: 100,
              endDensity: 25,
              diagonalAngle: 45,
              rowGap: 0.8,
              ringGap: 0.8,
            });
            expect(result.totalStones, `${layoutMode} on ${shape.id} gap=${gap}`).toBeGreaterThan(0);
            expect(result.clearance?.stone.violations, `${layoutMode} stone clearance`).toBe(0);
            expect(result.clearance?.hole.violations, `${layoutMode} hole clearance`).toBe(0);
            expect(result.boundary?.stoneViolations, `${layoutMode} stone boundary`).toBe(0);
            expect(result.boundary?.holeViolations, `${layoutMode} hole boundary`).toBe(0);
            for (const st of result.stones) {
              const orig = lookup.get(st.sizeId)!;
              expect(st.stoneDiameter).toBe(orig.stoneDiameter);
              expect(st.holeDiameter).toBe(orig.holeDiameter);
            }
          }
        }
      }
    }
  }, 30000);

  it('bir taş boyu çıkarıldığında seçili referans o boy olsa bile kalan boylarla yeniden hesaplar', () => {
    const heart = SHAPE_PRESETS.find((s) => s.id === 'heart')!;
    const remaining = STONE_SIZE_CATALOG.filter((s) => ['ss10', 'ss6'].includes(s.id));

    for (const layoutMode of ['border-fill', 'diagonal-rows', 'circular', 'spiral', 'double-line', 'size-gradient'] as const) {
      const result = calculatePlacement(heart, remaining, {
        ...settings,
        shapeId: 'heart',
        layoutMode,
        lineSizeId: 'ss16',
        borderSizeId: 'ss16',
        fillSizeId: 'ss16',
        borderFillType: 'grid',
        gap: 0.4,
        edgeGap: 0.8,
        gapBasis: 'hole',
      });
      expect(result.totalStones).toBeGreaterThan(0);
      expect(result.stones.every((s) => s.sizeId === 'ss10' || s.sizeId === 'ss6')).toBe(true);
      expect(result.clearance?.hole.violations).toBe(0);
    }
  });

  it('çift çizgi takibi açık çizgi ve kapalı şekilde her iki aralıkla çakışmasız çalışır', () => {
    const openLine = SHAPE_PRESETS.find((s) => s.id === 'open-line')!;
    const heart = SHAPE_PRESETS.find((s) => s.id === 'heart')!;
    const sizes = STONE_SIZE_CATALOG.filter((s) => s.id === 'ss10');

    for (const shape of [openLine, heart]) {
      for (const gap of [0.4, 1.2]) {
        const both = calculatePlacement(shape, sizes, {
          ...settings,
          layoutMode: 'double-line',
          lineSizeId: 'ss10',
          doubleLineOffset: 1.0,
          doubleLineSide: 'both',
          gap,
          gapBasis: 'hole',
        });
        const left = calculatePlacement(shape, sizes, {
          ...settings,
          layoutMode: 'double-line',
          lineSizeId: 'ss10',
          doubleLineOffset: 1.0,
          doubleLineSide: 'left',
          gap,
          gapBasis: 'hole',
        });
        expect(both.totalStones).toBeGreaterThan(left.totalStones);
        expect(both.clearance?.stone.violations).toBe(0);
        expect(both.clearance?.hole.violations).toBe(0);
      }
    }
  });

  it('tüm manuel taş dağılım oranlarını (50/30/20, 20/30/50, 10/80/10, 0/50/50, 100/0/0) 0.4 mm yoğun dizilimde ihlalsiz hesaplar', () => {
    const heart = SHAPE_PRESETS.find((s) => s.id === 'heart')!;
    const sizes = STONE_SIZE_CATALOG.filter((s) => ['ss6', 'ss10', 'ss16'].includes(s.id));

    const presets = [
      { ratios: { ss6: 50, ss10: 30, ss16: 20 }, maxDiff: 9 },
      { ratios: { ss6: 20, ss10: 30, ss16: 50 }, maxDiff: 12 },
      { ratios: { ss6: 10, ss10: 80, ss16: 10 }, maxDiff: 9 },
      { ratios: { ss6: 0, ss10: 50, ss16: 50 }, maxDiff: 9 },
      { ratios: { ss6: 100, ss10: 0, ss16: 0 }, maxDiff: 0.1 },
    ];

    for (const p of presets) {
      const result = calculatePlacement(heart, sizes, {
        ...settings,
        shapeId: 'heart',
        selectedSizeIds: ['ss16', 'ss10', 'ss6'],
        layoutMode: 'free-mix',
        gap: 0.4,
        edgeGap: 0.8,
        gapBasis: 'hole',
        step: 1.5,
        seed: 1,
        sizeRatios: p.ratios,
      });

      expect(result.totalStones).toBeGreaterThan(40);
      expect(result.clearance?.hole.violations).toBe(0);
      expect(result.boundary?.holeViolations).toBe(0);
      expect(result.targetRatios).toBeDefined();
      expect(result.actualRatios).toBeDefined();

      for (const size of sizes) {
        if (p.ratios[size.id as keyof typeof p.ratios] === 0) {
          expect(result.countsBySize[size.id]).toBe(0);
        } else {
          const target = result.targetRatios![size.id];
          const actual = result.actualRatios![size.id];
          expect(Math.abs(actual - target)).toBeLessThanOrEqual(p.maxDiff);
        }
      }
    }
  });
});



it('limits counts without changing either diameter and reports shortfalls', async()=>{
  const {runPlacementAsync}=await import('./realPlacement');
  const sizes=STONE_SIZE_CATALOG.slice(0,2).map(s=>({...s,holeDiameter:s.stoneDiameter+0.8}));
  const ids=sizes.map(s=>s.id);
  const run=(n:number)=>runPlacementAsync(SHAPE_PRESETS.find(s=>s.id==="heart")!,sizes,{
    ...settings,selectedSizeIds:ids,sizeCounts:{[ids[0]]:n,[ids[1]]:3},gapBasis:'stone',density:10,
  },{optimizationLevel:'quick',timeBudgetMs:1000});
  const result=await run(7);
  expect(result.countsBySize).toEqual({[ids[0]]:7,[ids[1]]:3});
  expect(result.clearance?.hole.violations).toBe(0);
  expect(result.boundary?.holeViolations).toBe(0);
  expect((await run(19000)).layoutWarning).toContain('Eksik taşlar');
  await expect(run(20000)).rejects.toThrow(/20.000/);
},10000);

it('keeps clearance between three zones',()=>{
  const sizes=STONE_SIZE_CATALOG.slice(0,2);
  const result=calculatePlacement(SHAPE_PRESETS.find(s=>s.id==="heart")!,sizes,{...settings,layoutMode:'regional',
    regionFirst:'grid',regionSecond:'honeycomb',regionThird:'natural-mixed'});
  expect(result.totalStones).toBeGreaterThan(0);
  expect(result.clearance?.stone.violations).toBe(0);
});

it('shares exact quantities across disconnected pieces without resizing',async()=>{
  const {runPlacementAsync}=await import('./realPlacement');
  const rect=(x:number,w:number)=>[{x,y:0},{x:x+w,y:0},{x:x+w,y:w},{x,y:w}];
  const shape={...SHAPE_PRESETS[0],isOpen:false,outer:rect(0,9),holes:[],widthMm:60,heightMm:40,
    extraComponents:[{outer:rect(20,40),holes:[]}]};
  const sizes=STONE_SIZE_CATALOG.filter(s=>['ss6','ss10'].includes(s.id));
  const sizeCounts={ss6:12,ss10:8};
  const result=await runPlacementAsync(shape,sizes,{...settings,selectedSizeIds:Object.keys(sizeCounts),sizeCounts},
    {optimizationLevel:'quick',timeBudgetMs:2000});
  expect(result.countsBySize).toEqual(sizeCounts);
  expect(result.stones.some(s=>s.x<10)).toBe(true);
  expect(result.stones.some(s=>s.x>20)).toBe(true);
});
