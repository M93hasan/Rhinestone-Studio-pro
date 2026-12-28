import parseString from 'dxf/lib/parseString';
import { describe, expect, it } from 'vitest';
import { buildCutDxfExport, shapeToDxfReference } from './dxfExport';
import { prepareCutDxfExport } from '../../worker/cutExport';
import { SHAPE_PRESETS } from '../data/presets';
import type { PlacedStone, ShapePreset } from '../types/studio';

describe('DXF kesim çıktısı (R2000 mm)', () => {
  it('hazır açık ve kapalı şekillerde sunucu ve yerel referans çıktıları eşleşir', () => {
    const stones: PlacedStone[] = [{ id: 'ss10-1', x: 10, y: 10, sizeId: 'ss10', ssCode: 'SS10', stoneDiameter: 2.8, holeDiameter: 3, colorHex: '#0f766e' }];
    for (const shape of SHAPE_PRESETS) {
      const local = buildCutDxfExport(stones, shape.name, { includeReference: true, shape }).dxfText;
      expect(prepareCutDxfExport(stones, 0.4, shape.heightMm, shapeToDxfReference(shape))).toBe(local);
    }
  });
  it('delik çapına göre $INSUNITS=4 milimetre CIRCLE ve dosya adı üretir', () => {
    const stones: PlacedStone[] = [
      {
        id: 'ss16-1',
        x: 10,
        y: 15,
        sizeId: 'ss16',
        ssCode: 'SS16',
        stoneDiameter: 4.0,
        holeDiameter: 4.2,
        colorHex: '#d97706',
      },
      {
        id: 'ss10-2',
        x: 20,
        y: 25,
        sizeId: 'ss10',
        ssCode: 'SS10',
        stoneDiameter: 2.8,
        holeDiameter: 3.0,
        colorHex: '#0f766e',
      },
    ];
    const exported = buildCutDxfExport(stones, 'Çift Halka', { heightMm: 40 });
    expect(exported.filename).toBe('cift-halka-delikler.dxf');
    expect(exported.holeCount).toBe(2);
    expect(exported.dxfText).toContain('AC1015');

    const parsed = parseString(exported.dxfText) as {
      header: { insUnits: number };
      entities: Array<{ type: string; layer: string; x: number; y: number; r: number }>;
    };
    expect(parsed.header.insUnits).toBe(4);
    expect(parsed.entities).toHaveLength(2);
    expect(parsed.entities[0]).toMatchObject({ type: 'CIRCLE', layer: 'HOLES', x: 10, y: 25, r: 2.1 });
    expect(parsed.entities[1]).toMatchObject({ type: 'CIRCLE', layer: 'HOLES', x: 20, y: 15, r: 1.5 });
  });

  it('referans kontur, detay, açık çizgi ve CAD işaret katmanlarını koruyarak DXF yazar', () => {
    const shape: ShapePreset = {
      id: 'custom-svg',
      name: 'Detaylı Kalıp',
      description: 'DXF',
      sourceFormat: 'dxf',
      hasHoles: false,
      outer: [
        { x: 0, y: 0 },
        { x: 50, y: 0 },
        { x: 50, y: 30 },
        { x: 0, y: 30 },
      ],
      holes: [],
      detailContours: [
        {
          points: [
            { x: 10, y: 10 },
            { x: 20, y: 10 },
            { x: 20, y: 20 },
            { x: 10, y: 20 },
          ],
          layer: 'INNER_DETAIL',
          colorNumber: 1,
        },
      ],
      openPaths: [
        {
          points: [
            { x: 5, y: 15 },
            { x: 45, y: 15 },
          ],
          layer: 'STITCH',
          colorNumber: 3,
        },
      ],
      auxMarks: [{ kind: 'text', point: { x: 12, y: 8 }, text: 'K42', heightMm: 3, rotationDeg: 0, layer: 'LABELS' }],
      widthMm: 50,
      heightMm: 30,
    };
    const stones: PlacedStone[] = [
      {
        id: 'ss10-1',
        x: 25,
        y: 15,
        sizeId: 'ss10',
        ssCode: 'SS10',
        stoneDiameter: 2.8,
        holeDiameter: 3.0,
        colorHex: '#0f766e',
      },
    ];
    const exported = buildCutDxfExport(stones, shape.name, { includeReference: true, shape });
    expect(prepareCutDxfExport(stones, 0.4, shape.heightMm, shapeToDxfReference(shape))).toBe(exported.dxfText);
    const parsed = parseString(exported.dxfText) as {
      entities: Array<{ type: string; layer: string; closed?: boolean }>;
    };
    expect(parsed.entities.some((e) => e.type === 'CIRCLE' && e.layer === 'HOLES')).toBe(true);
    expect(parsed.entities.some((e) => e.type === 'LWPOLYLINE' && e.layer === 'PARTS' && e.closed)).toBe(true);
    expect(parsed.entities.some((e) => e.type === 'LWPOLYLINE' && e.layer === 'INNER_DETAIL' && e.closed)).toBe(true);
    expect(parsed.entities.some((e) => e.type === 'LWPOLYLINE' && e.layer === 'STITCH' && !e.closed)).toBe(true);
    expect(parsed.entities.some((e) => e.type === 'TEXT' && e.layer === 'LABELS')).toBe(true);
  });
});

