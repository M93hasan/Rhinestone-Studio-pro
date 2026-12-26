import { describe, expect, it } from 'vitest';
import { buildCutSvgExport } from './svgExport';
import type { PlacedStone } from '../types/studio';

describe('SVG kesim çıktısı entegrasyonu', () => {
  it('delik çapına göre mm birimli SVG metni ve dosya adı üretir', () => {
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
    ];
    const exported = buildCutSvgExport(stones, 'Çift Halka');
    expect(exported.filename).toBe('cift-halka-delikler.svg');
    expect(exported.holeCount).toBe(1);
    expect(exported.svgText).toContain('r="2.1"');
    expect(exported.svgText).toContain('mm"');
  });
});
