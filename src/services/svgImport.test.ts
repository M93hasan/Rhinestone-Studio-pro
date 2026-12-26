import { describe, expect, it } from 'vitest';
import { importSvgShape, scaleShapePreset } from './svgImport';

describe('SVG içe aktarma', () => {
  it('fiziksel mm birimli iç boşluklu SVG şeklini dış sınır ve delik olarak ayırır', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="60mm" viewBox="0 0 60 60">
        <path fill-rule="evenodd" d="M 0 0 L 60 0 L 60 60 L 0 60 Z M 20 20 L 40 20 L 40 40 L 20 40 Z" />
      </svg>
    `;
    const shape = importSvgShape(svg, 'kare-cerceve.svg');
    expect(shape.id).toBe('custom-svg');
    expect(shape.name).toBe('kare-cerceve');
    expect(shape.isOpen).toBe(false);
    expect(shape.hasHoles).toBe(true);
    expect(shape.holes).toHaveLength(1);
    expect(shape.widthMm).toBeCloseTo(60, 1);
    expect(shape.heightMm).toBeCloseTo(60, 1);
  });

  it('açık polyline veya path öğesini isOpen=true olarak içe aktarır', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
        <path d="M 10 40 Q 50 5 90 40" fill="none" stroke="#000" />
      </svg>
    `;
    const shape = importSvgShape(svg, 'yay.svg');
    expect(shape.isOpen).toBe(true);
    expect(shape.hasHoles).toBe(false);
    expect(shape.outer.length).toBeGreaterThan(5);
    expect(shape.widthMm).toBeCloseTo(80, 1);
  });

  it('hedef genişliğe göre orantılı mm ölçeklemesi yapar', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect x="0" y="0" width="40" height="20" /></svg>`;
    const shape = importSvgShape(svg, 'dikdortgen.svg');
    const resized = scaleShapePreset(shape, 120);
    expect(resized.widthMm).toBeCloseTo(120, 1);
    expect(resized.heightMm).toBeCloseTo(60, 1);
  });

  it('desteklenen çizim yoksa anlaşılır Türkçe hata verir', () => {
    expect(() => importSvgShape('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).toThrow(
      /desteklenen çizim öğesi/i,
    );
  });

  it('500 mm genişliği sessizce küçültmeden korur', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="500mm" height="200mm" viewBox="0 0 500 200"><rect width="500" height="200"/></svg>';
    const shape = importSvgShape(svg);
    expect(shape.widthMm).toBe(500);
    expect(shape.heightMm).toBe(200);
  });

  it('preserveAspectRatio none ile iki ekseni ayrı ölçekler', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="50mm" viewBox="0 0 100 100" preserveAspectRatio="none"><rect width="100" height="100"/></svg>';
    const shape = importSvgShape(svg);
    expect(shape.widthMm).toBe(100);
    expect(shape.heightMm).toBe(50);
  });

  it('ayrı bileşenleri korur ve örtüşen dolu şekilleri açıkça reddeder', () => {
    const start = '<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100">';
    const separate = importSvgShape(start+'<rect width="20" height="20"/><rect x="60" width="20" height="20"/></svg>');
    expect(separate.extraComponents).toHaveLength(1);
    expect(separate.widthMm).toBe(80);
    expect(() => importSvgShape(start+'<rect width="100" height="100"/><rect x="20" y="20" width="20" height="20"/></svg>')).toThrow(/örtüşen SVG/i);
  });

  it('ölçüsü olmayan SVG için uyarı verir; fiziksel dikey çizgiyi korur', () => {
    const noSize = importSvgShape('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect width="80" height="40"/></svg>');
    expect(noSize.importWarning).toMatch(/80 mm/);
    const vertical = importSvgShape('<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100"><line x1="5" y1="0" x2="5" y2="100"/></svg>');
    expect(vertical.widthMm).toBe(0);
    expect(vertical.heightMm).toBe(100);
  });
});

