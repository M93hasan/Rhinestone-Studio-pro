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

  it('yuvarlatılmış dikdörtgen, CSS <style>, <defs>/<use>/<symbol> ve görünmez çerçeve elemesini destekler', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100">
        <style>.hidden { display: none; } .outline { fill: none; stroke: #0f766e; }</style>
        <defs><symbol id="btn" viewBox="0 0 20 20"><rect width="20" height="20" rx="4" /></symbol></defs>
        <rect width="100" height="100" style="fill:none" />
        <rect class="hidden" width="80" height="80" />
        <g class="outline">
          <use href="#btn" x="0" y="0" width="20" height="20" />
          <use href="#btn" x="40" y="0" width="20" height="20" />
        </g>
      </svg>
    `;
    const shape = importSvgShape(svg, 'stil-use.svg');
    expect(shape.isOpen).toBe(false);
    expect(shape.extraComponents).toHaveLength(1);
    expect(shape.widthMm).toBeCloseTo(60, 1);
    expect(shape.outer.length).toBeGreaterThan(8);
  });

  it('çoklu açık çizgileri ve kapalı şekil + açık çizgi + detay kontur karışımını korur', () => {
    const multiOpen = importSvgShape(
      '<svg xmlns="http://www.w3.org/2000/svg" width="80mm" height="40mm" viewBox="0 0 80 40"><line x1="0" y1="10" x2="80" y2="10"/><line x1="10" y1="30" x2="60" y2="30"/></svg>',
      'coklu-cizgi.svg',
    );
    expect(multiOpen.isOpen).toBe(true);
    expect(multiOpen.openPaths).toHaveLength(1);

    const mixed = importSvgShape(
      `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100">
        <rect x="0" y="0" width="80" height="80" fill="#fff" stroke="#000"/>
        <rect x="20" y="20" width="40" height="40" fill="none" stroke="#0f766e"/>
        <line x1="10" y1="40" x2="70" y2="40" stroke="#b45309"/>
      </svg>`,
      'karisik.svg',
    );
    expect(mixed.isOpen).toBe(false);
    expect(mixed.detailContours).toHaveLength(1);
    expect(mixed.openPaths).toHaveLength(1);
  });

  it('basit SVG DOCTYPE başlıklarını dış kaynağa erişmeden içe aktarır', () => {
    for (const doctype of ['<!DOCTYPE svg>', '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">', "<!DOCTYPE svg SYSTEM 'https://example.test/svg.dtd'>"]) {
      const result = importSvgShape(`${doctype}<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="10mm" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`);
      expect(result.widthMm).toBe(10);
      expect(result.heightMm).toBe(10);
    }
  });

  it('ENTITY, dahili DTD, script ve harici href içeren SVG dosyalarını reddeder', () => {
    expect(() => importSvgShape('<!DOCTYPE svg [<!ENTITY x "deneme">]><svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>')).toThrow(/DOCTYPE|ENTITY/i);
    expect(() => importSvgShape('<!ENTITY x SYSTEM "https://example.test/x"><svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>')).toThrow(/ENTITY/i);
    expect(() => importSvgShape('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="10" height="10"/></svg>')).toThrow(/script/i);
    expect(() => importSvgShape('<svg xmlns="http://www.w3.org/2000/svg"><use href="https://example.com/a.svg#x"/></svg>')).toThrow(/harici/i);
  });
});



