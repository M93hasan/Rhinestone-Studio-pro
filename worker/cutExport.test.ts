import { describe, expect, it } from 'vitest';
import { prepareCutExport } from './cutExport';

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
});
