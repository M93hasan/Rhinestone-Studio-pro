import { describe, expect, it } from 'vitest';
import { importDxfShape, isDxfContent } from './dxfImport';
import { scaleShapePreset } from './svgImport';

const dxf = (entities: string, units = 4) =>
  `0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n${units}\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${entities}0\nENDSEC\n0\nEOF\n`;

const poly = (points: number[][], layer = 'cut', color?: number) =>
  `0\nLWPOLYLINE\n8\n${layer}\n${color !== undefined ? `62\n${color}\n` : ''}90\n${points.length}\n70\n1\n${points
    .map(([x, y, b = 0]) => `10\n${x}\n20\n${y}\n42\n${b}\n`)
    .join('')}`;

const line = (x: number, y: number, u: number, v: number, layer = '0', color?: number) =>
  `0\nLINE\n8\n${layer}\n${color !== undefined ? `62\n${color}\n` : ''}10\n${x}\n20\n${y}\n11\n${u}\n21\n${v}\n`;

const withBlocks = (entities: string, blocks: string) =>
  dxf(entities).replace(
    '0\nSECTION\n2\nENTITIES',
    `0\nSECTION\n2\nBLOCKS\n${blocks}0\nENDSEC\n0\nSECTION\n2\nENTITIES`,
  );

const block = (name: string, entities: string, x = 0, y = 0) =>
  `0\nBLOCK\n2\n${name}\n10\n${x}\n20\n${y}\n${entities}0\nENDBLK\n`;

const insert = (name: string, extra = '') => `0\nINSERT\n2\n${name}\n10\n0\n20\n0\n${extra}`;

describe('DXF içe aktarma (M93hasan/nesting uyumu)', () => {
  it('DXF içeriğini uzantıdan veya SECTION başlığından tanır', () => {
    expect(isDxfContent(dxf(line(0, 0, 10, 0)), 'cizim.txt')).toBe(true);
    expect(isDxfContent('', 'ornek.DXF')).toBe(true);
    expect(isDxfContent('<svg></svg>', 'ornek.svg')).toBe(false);
  });

  it('kavisli (bulge) yarım daireyi ve LINE+ARC birleşimini kapalı kontur olarak okur', () => {
    const bulged = importDxfShape(dxf(poly([[0, 0, 1], [20, 0]])), 'yarimdaire.dxf');
    expect(bulged.isOpen).toBe(false);
    expect(bulged.widthMm).toBeCloseTo(20, 1);
    expect(bulged.heightMm).toBeCloseTo(10, 1);
    expect(bulged.outer.length).toBeGreaterThan(8);

    const arc = '0\nARC\n10\n0\n20\n0\n40\n10\n50\n0\n51\n180\n';
    const joined = importDxfShape(dxf(arc + line(-10, 0, 10, 0)), 'yay-kapatma.dxf');
    expect(joined.isOpen).toBe(false);
    expect(joined.widthMm).toBeCloseTo(20, 1);
    expect(joined.heightMm).toBeCloseTo(10, 1);
  });

  it('$INSUNITS birimini, birimsiz ölçeği ve katman filtresini uygular', () => {
    const outer = poly([[0, 0], [4, 0], [4, 4], [0, 4]], 'cut');
    const hole = poly([[1, 1], [2, 1], [2, 2], [1, 2]], 'holes');
    const inchText = dxf(outer + hole, 1);
    const shape = importDxfShape(inchText, 'inc.dxf');
    expect(shape.widthMm).toBeCloseTo(101.6, 1);
    expect(shape.holes).toHaveLength(1);
    expect(shape.layers).toEqual(['cut', 'holes']);
    expect(shape.unitlessDxf).toBe(false);

    const filtered = importDxfShape(inchText, 'inc.dxf', { layers: ['cut'] });
    expect(filtered.holes).toHaveLength(0);
    expect(filtered.layers).toEqual(['cut', 'holes']);

    const unitless = importDxfShape(dxf(outer, 0), 'birimsiz.dxf', { scale: 25.4 });
    expect(unitless.unitlessDxf).toBe(true);
    expect(unitless.widthMm).toBeCloseTo(101.6, 1);
    expect(unitless.importWarning).toContain('25.4 mm');
  });

  it('delik içindeki konturları detay kontur, açık çizgileri openPaths ve POINT/TEXT öğelerini auxMarks olarak korur', () => {
    const outer = poly([[0, 0], [60, 0], [60, 40], [0, 40]], 'OUTER');
    const hole = poly([[5, 5], [55, 5], [55, 35], [5, 35]], 'HOLE');
    const inner = poly([[15, 15], [30, 15], [30, 25], [15, 25]], 'INNER', 1);
    const openMark = line(10, 20, 50, 20, 'STITCH', 3);
    const pointMark = '0\nPOINT\n8\nMARKS\n10\n20\n20\n20\n';
    const textMark = '0\nTEXT\n8\nLABELS\n10\n12\n20\n10\n40\n3\n1\nSOL-42\n50\n15\n';

    const shape = importDxfShape(dxf(outer + hole + inner + openMark + pointMark + textMark), 'ayakkabi.dxf');
    expect(shape.isOpen).toBe(false);
    expect(shape.holes).toHaveLength(1);
    expect(shape.detailContours).toHaveLength(1);
    expect(shape.detailContours?.[0].layer).toBe('INNER');
    expect(shape.openPaths).toHaveLength(1);
    expect(shape.openPaths?.[0].layer).toBe('STITCH');
    expect(shape.auxMarks).toHaveLength(2);
    expect(shape.auxMarks?.some((m) => m.kind === 'point')).toBe(true);
    expect(shape.auxMarks?.some((m) => m.kind === 'text' && m.text === 'SOL-42')).toBe(true);

    const scaled = scaleShapePreset(shape, 120);
    expect(scaled.widthMm).toBeCloseTo(120, 1);
    expect(scaled.heightMm).toBeCloseTo(80, 1);
    expect(scaled.detailContours).toHaveLength(1);
    expect(scaled.openPaths).toHaveLength(1);
    expect(scaled.auxMarks).toHaveLength(2);
  });

  it('yalnızca açık çizgilerden oluşan DXF dosyasını çoklu açık çizgi olarak içe aktarır', () => {
    const entities = line(0, 0, 50, 0, 'L1') + line(0, 15, 30, 15, 'L2');
    const shape = importDxfShape(dxf(entities), 'cizgiler.dxf');
    expect(shape.isOpen).toBe(true);
    expect(shape.widthMm).toBeCloseTo(50, 1);
    expect(shape.heightMm).toBeCloseTo(15, 1);
    expect(shape.openPaths).toHaveLength(1);
  });

  it('eski tip POLYLINE/VERTEX/SEQEND, iç içe INSERT blok dizileri, ELLIPSE ve rasyonel SPLINE okur', () => {
    const vertices = [[0, 0], [10, 0], [10, 10], [0, 10]]
      .map(([x, y]) => `0\nVERTEX\n10\n${x}\n20\n${y}\n`)
      .join('');
    const polyRes = importDxfShape(dxf(`0\nPOLYLINE\n70\n1\n${vertices}0\nSEQEND\n`), 'eski.dxf');
    expect(polyRes.widthMm).toBeCloseTo(10, 1);
    expect(() => importDxfShape(dxf(`0\nPOLYLINE\n70\n1\n${vertices}`), 'bozuk.dxf')).toThrow(/SEQEND/);

    const shapeBlock = poly([[5, 6], [15, 6], [15, 11], [5, 11]], '0');
    const blocks = block('part', shapeBlock, 5, 6) + block('nested', insert('part', '10\n2\n20\n3\n'), 2, 3);
    const input = insert('nested', '8\nCUT\n41\n2\n42\n3\n50\n90\n70\n2\n44\n40\n');
    const blockShape = importDxfShape(withBlocks(input, blocks), 'bloklar.dxf');
    expect(blockShape.extraComponents).toHaveLength(1);
    expect(blockShape.layers).toContain('CUT');

    const ellipseEnt = '0\nELLIPSE\n10\n0\n20\n0\n11\n20\n21\n0\n40\n0.5\n41\n0\n42\n' + 2 * Math.PI + '\n';
    const ellipseShape = importDxfShape(dxf(ellipseEnt), 'elips.dxf');
    expect(ellipseShape.widthMm).toBeCloseTo(40, 1);
    expect(ellipseShape.heightMm).toBeCloseTo(20, 1);

    const splineEnt =
      '0\nSPLINE\n70\n4\n71\n2\n72\n6\n73\n3\n' +
      [0, 0, 0, 1, 1, 1].map((k) => `40\n${k}\n`).join('') +
      [1, Math.SQRT1_2, 1].map((w) => `41\n${w}\n`).join('') +
      [[10, 0], [10, 10], [0, 10]].map(([x, y]) => `10\n${x}\n20\n${y}\n`).join('');
    const splineShape = importDxfShape(dxf(splineEnt + line(0, 10, 0, 0) + line(0, 0, 10, 0)), 'spline.dxf');
    expect(splineShape.isOpen).toBe(false);
    expect(splineShape.widthMm).toBeCloseTo(10, 1);
  });

  it('küçük sıfıra yakın alanlı periyodik SPLINE detaylarını ve ikili DXF reddini doğru işler', () => {
    const knots = [0, 0, 0, 0, 0.5, 0.5, 0.5, 1, 1, 1, 1];
    const tinyPts = [
      [5.1831, 1.7561],
      [4.3124, 2.9828],
      [3.395, 4.2756],
      [2.5643, 5.4457],
      [2.5643, 5.4457],
      [5.1831, 1.7561],
      [5.1831, 1.7561],
    ];
    const tinySpline =
      '0\nSPLINE\n8\nCUT\n70\n11\n71\n3\n72\n11\n73\n7\n74\n0\n' +
      knots.map((k) => `40\n${k}\n`).join('') +
      tinyPts.map(([x, y]) => `10\n${x}\n20\n${y}\n30\n0\n`).join('');
    const outline = poly([[0, 0], [30, 0], [30, 30], [0, 30]], 'CUT');
    const shape = importDxfShape(dxf(outline + tinySpline), 'tiny-spline.dxf');
    expect(shape.openPaths).toHaveLength(1);
    expect(shape.importWarning).toContain('periyodik SPLINE');

    expect(() => importDxfShape('AutoCAD Binary DXF\0', 'binary.dxf')).toThrow(/Binary/i);
  });
});
