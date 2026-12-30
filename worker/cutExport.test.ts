/// <reference path="../src/types/dxf.d.ts" />
import { describe, expect, it } from 'vitest';
import { prepareCutExport, prepareCutDxfExport } from './cutExport';
import parseString from 'dxf/lib/parseString';

describe('sunucu kesim çıktısı', () => {
  it('milimetre ölçülerini ve delik çapını korur', () => {
    expect(prepareCutExport([{ x: 3, y: 4, stoneDiameter: 3, holeDiameter: 4 }], 0.4)).toContain('r="2"');
  });
  it('taş veya delik aralığı ihlal edildiğinde çıktıyı reddeder', () => {
    const stones = [{ x: 0, y: 0, stoneDiameter: 2, holeDiameter: 4 }, { x: 3, y: 0, stoneDiameter: 2, holeDiameter: 4 }];
    expect(() => prepareCutExport(stones, 0.4)).toThrow(/ihlali/);
  });
  it('boş veya sınırı aşan istekleri reddeder', () => {
    expect(() => prepareCutExport([], 0.4)).toThrow();
    expect(() => prepareCutExport([{ x: 0, y: 0, stoneDiameter: 2, holeDiameter: 2 }], -1)).toThrow();
  });
  it('DXF kapasite uyumsuzluğunu 5001 ve 20000 taş ile yakalar', () => {
    const stones = Array.from({ length: 20000 }, (_, i) => ({
      x: (i % 200) * 3, y: Math.floor(i / 200) * 3, stoneDiameter: 2, holeDiameter: 2,
    }));
    for (const count of [5000, 5001, 20000]) {
      const parsed = parseString(prepareCutDxfExport(stones.slice(0, count), 0.4)) as {
        header: { insUnits: number }; entities: Array<{ type: string; layer: string }>;
      };
      expect(parsed.header.insUnits).toBe(4);
      expect(parsed.entities.filter(e => e.type === 'CIRCLE' && e.layer === 'HOLES')).toHaveLength(count);
    }
    expect(() => prepareCutDxfExport([...stones, { x: 0, y: 400, stoneDiameter: 2, holeDiameter: 2 }], 0.4)).toThrow(/taş sayısı/);
  });
  it('DXF delikleriyle birlikte şekil ve açık referans çizgilerini korur', () => {
    const reference = { outlines: [{ points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], closed: true, layer: 'PARTS' }], openPaths: [{ points: [{ x: 1, y: 2 }, { x: 3, y: 4 }], layer: 'MARKS' }] };
    const text = prepareCutDxfExport([{ x: 5, y: 5, stoneDiameter: 2, holeDiameter: 2 }], 0.4, 10, reference);
    const parsed = parseString(text) as { header: { insUnits: number }; entities: Array<{ type: string; layer: string }> };
    expect(parsed.header.insUnits).toBe(4);
    expect(parsed.entities).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'CIRCLE', layer: 'HOLES' }), expect.objectContaining({ type: 'LWPOLYLINE', layer: 'PARTS' }), expect.objectContaining({ type: 'LWPOLYLINE', layer: 'MARKS' })]));
  });
  it('bozuk referans çizgilerini DXF oluşturmadan reddeder', () => {
    const stones = [{ x: 5, y: 5, stoneDiameter: 2, holeDiameter: 2 }];
    expect(() => prepareCutDxfExport(stones, 0.4, 10, { outlines: [{ points: [{ x: 0, y: 0 }, { x: Infinity, y: 1 }, { x: 1, y: 1 }] }] })).toThrow(/Geçersiz/);
    expect(() => prepareCutDxfExport(stones, 0.4, 10, { outlines: [{ layer: 'PARTS\n0', points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] }] })).toThrow(/Geçersiz/);
  });
  it('yüksekliği sıfır olan yatay çizgi için sunucu DXF çıktısı üretir', () => {
    const stones = [{ x: 5, y: 0, stoneDiameter: 2, holeDiameter: 2 }];
    const reference = { outlines: [{ points: [{ x: 0, y: 0 }, { x: 20, y: 0 }], closed: false, layer: 'PARTS' }] };
    const text = prepareCutDxfExport(stones, 0.4, 0, reference);
    const parsed = parseString(text) as { entities: Array<{ type: string; layer: string }> };
    expect(parsed.entities).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'CIRCLE', layer: 'HOLES' }), expect.objectContaining({ type: 'LWPOLYLINE', layer: 'PARTS' })]));
    expect(() => prepareCutDxfExport(stones, 0.4, -1, reference)).toThrow(/Geçersiz/);
  });
});


