import {orientedProfile} from './stone-profile.mjs';
import { cutColors } from './cut-colors.mjs';
/**
 * R2000 (AC1015) milimetre tabanlı DXF kesim çıktısı.
 * M93hasan/nesting (web/src/export/dxf.ts) şablonuna uygun olarak her taş deliği için
 * HOLES katmanında CIRCLE öğesi yazar; isteğe bağlı olarak referans kontur, detay,
 * açık çizgi ve işaret katmanlarını da ayrı katmanlarda ekler.
 */
export function exportCutDxf(stones, options = {}) {
  if (!Array.isArray(stones) || stones.length === 0) throw new Error('En az bir taş gereklidir.');
  if (
    stones.some(
      (s) =>
        !s ||
        !Number.isFinite(s.x) ||
        !Number.isFinite(s.y) ||
        !Number.isFinite(s.holeDiameter) ||
        s.holeDiameter < 0.000002 ||
        Math.abs(s.x) > 1e8 ||
        Math.abs(s.y) > 1e8 ||
        s.holeDiameter > 1e8,
    )
  ) {
    throw new Error('Geçersiz taş konumu veya delik çapı.');
  }

  const n = (value) => Number(value.toFixed(6));
  const reference = options.includeReference ? options.reference : undefined;

  let flipHeight = Number.isFinite(options.heightMm) && options.heightMm > 0 ? options.heightMm : 0;
  for (const s of stones) {
    flipHeight = Math.max(flipHeight, s.y + s.holeDiameter / 2);
  }
  if (reference) {
    const collectY = (pts) => {
      for (const p of pts ?? []) {
        if (p && Number.isFinite(p.y)) flipHeight = Math.max(flipHeight, p.y);
      }
    };
    for (const ring of reference.outlines ?? []) collectY(ring.points);
    for (const detail of reference.details ?? []) collectY(detail.points);
    for (const open of reference.openPaths ?? []) collectY(open.points);
    for (const mark of reference.auxMarks ?? []) {
      if (mark?.point && Number.isFinite(mark.point.y)) flipHeight = Math.max(flipHeight, mark.point.y);
    }
  }

  const flipY = (y) => n(flipHeight - y);

  let nextHandle = 0x100;
  const handle = () => (nextHandle++).toString(16).toUpperCase();
  const sanitizeLayer = (name, fallback) => {
    const clean = typeof name === 'string' ? name.replace(/[\r\n]/g, '').trim() : '';
    return clean || fallback;
  };
  const colorGroup = (color) =>
    Number.isInteger(color) && color >= 1 && color <= 255 ? `62\n${color}\n` : '';

  const layerSet = new Set(['0', 'HOLES']);
  if (reference) {
    for (const item of reference.outlines ?? []) layerSet.add(sanitizeLayer(item.layer, 'PARTS'));
    for (const item of reference.details ?? []) layerSet.add(sanitizeLayer(item.layer, 'DETAILS'));
    for (const item of reference.openPaths ?? []) layerSet.add(sanitizeLayer(item.layer, 'MARKS'));
    for (const item of reference.auxMarks ?? []) layerSet.add(sanitizeLayer(item.layer, 'MARKS'));
  }
  const layerNames = [...layerSet];

  const layers = layerNames
    .map(
      (layer) =>
        `0\nLAYER\n5\n${handle()}\n330\n10\n100\nAcDbSymbolTableRecord\n100\nAcDbLayerTableRecord\n2\n${layer}\n70\n0\n62\n7\n6\nCONTINUOUS\n`,
    )
    .join('');

  const circleEntity = (x, y, radius, layer = 'HOLES', color) =>
    `0\nCIRCLE\n5\n${handle()}\n330\n21\n100\nAcDbEntity\n8\n${layer}\n${colorGroup(color)}100\nAcDbCircle\n10\n${n(x)}\n20\n${flipY(y)}\n30\n0\n40\n${n(radius)}\n`;

  const polylineEntity = (points, closed, layer, color) => {
    if (!Array.isArray(points) || points.length < (closed ? 3 : 2)) return '';
    return `0\nLWPOLYLINE\n5\n${handle()}\n330\n21\n100\nAcDbEntity\n8\n${layer}\n${colorGroup(color)}100\nAcDbPolyline\n90\n${points.length}\n70\n${closed ? 1 : 0}\n${points.map((p) => `10\n${n(p.x)}\n20\n${flipY(p.y)}\n`).join('')}`;
  };

  const auxEntity = (mark) => {
    if (!mark || !mark.point || !Number.isFinite(mark.point.x) || !Number.isFinite(mark.point.y)) return '';
    const layer = sanitizeLayer(mark.layer, 'MARKS');
    const color = colorGroup(mark.colorNumber);
    const x = n(mark.point.x);
    const y = flipY(mark.point.y);
    if (mark.kind === 'point') {
      return `0\nPOINT\n5\n${handle()}\n330\n21\n100\nAcDbEntity\n8\n${layer}\n${color}100\nAcDbPoint\n10\n${x}\n20\n${y}\n30\n0\n`;
    }
    const textVal = String(mark.text ?? '').replace(/[\r\n]/g, ' ');
    const heightMm = Number.isFinite(mark.heightMm) && mark.heightMm > 0 ? n(mark.heightMm) : 2.5;
    const rotation = Number.isFinite(mark.rotationDeg) ? n(((mark.rotationDeg % 360) + 360) % 360) : 0;
    if (mark.kind === 'mtext') {
      return `0\nMTEXT\n5\n${handle()}\n330\n21\n100\nAcDbEntity\n8\n${layer}\n${color}100\nAcDbMText\n10\n${x}\n20\n${y}\n30\n0\n40\n${heightMm}\n1\n${textVal}\n50\n${rotation}\n`;
    }
    return `0\nTEXT\n5\n${handle()}\n330\n21\n100\nAcDbEntity\n8\n${layer}\n${color}100\nAcDbText\n10\n${x}\n20\n${y}\n30\n0\n40\n${heightMm}\n1\n${textVal}\n50\n${rotation}\n100\nAcDbText\n`;
  };

  let entities = '';
  // Same enclosing diameter may represent several distinct cut profiles.
  const key=s=>JSON.stringify([s.holeDiameter,s.form??'round',s.width,s.height]);
  const keys=[...new Set(stones.map(key))].sort((a,b)=>JSON.parse(a)[0]-JSON.parse(b)[0]||a.localeCompare(b));
  const palette=cutColors(keys.map((_,i)=>({holeDiameter:i})));
  const colors=new Map(keys.map((k,i)=>[k,palette.get(i)]));
  for (const s of stones) {
    if(s.form!==undefined && s.form!=='round'){
      const {points,diameter}=orientedProfile(s);
      if(Math.abs(diameter-s.holeDiameter)>1e-7) throw new Error('Kesim ölçüsü uyuşmuyor.');
      entities+=polylineEntity(points.map(p=>({x:p.x+s.x,y:p.y+s.y})),true,'HOLES',colors.get(key(s))?.aci);
      continue;
    }
    entities += circleEntity(s.x, s.y, s.holeDiameter / 2, 'HOLES', colors.get(key(s))?.aci);
  }

  if (reference) {
    for (const item of reference.outlines ?? []) {
      entities += polylineEntity(
        item.points,
        item.closed !== false,
        sanitizeLayer(item.layer, 'PARTS'),
        item.colorNumber,
      );
    }
    for (const item of reference.details ?? []) {
      entities += polylineEntity(item.points, true, sanitizeLayer(item.layer, 'DETAILS'), item.colorNumber);
    }
    for (const item of reference.openPaths ?? []) {
      entities += polylineEntity(item.points, false, sanitizeLayer(item.layer, 'MARKS'), item.colorNumber);
    }
    for (const mark of reference.auxMarks ?? []) {
      entities += auxEntity(mark);
    }
  }

  // Standart CAD (QCAD / AutoCAD) DXF uyumu için *Model_Space ve *Paper_Space blok tanımları
  const spaces = [
    ['*Model_Space', '21', '23', '24'],
    ['*Paper_Space', '22', '25', '26'],
  ];
  const records = spaces
    .map(
      ([name, id]) =>
        `0\nBLOCK_RECORD\n5\n${id}\n330\n20\n100\nAcDbSymbolTableRecord\n100\nAcDbBlockTableRecord\n2\n${name}\n70\n0\n`,
    )
    .join('');
  const blocks = spaces
    .map(
      ([name, id, begin, end]) =>
        `0\nBLOCK\n5\n${begin}\n330\n${id}\n100\nAcDbEntity\n8\n0\n100\nAcDbBlockBegin\n2\n${name}\n70\n0\n10\n0\n20\n0\n30\n0\n3\n${name}\n1\n\n0\nENDBLK\n5\n${end}\n330\n${id}\n100\nAcDbEntity\n8\n0\n100\nAcDbBlockEnd\n`,
    )
    .join('');

  return `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$INSUNITS\n70\n4\n9\n$HANDSEED\n5\n${nextHandle.toString(16).toUpperCase()}\n0\nENDSEC\n0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n5\n10\n330\n0\n100\nAcDbSymbolTable\n70\n${layerNames.length}\n${layers}0\nENDTAB\n0\nTABLE\n2\nBLOCK_RECORD\n5\n20\n330\n0\n100\nAcDbSymbolTable\n70\n2\n${records}0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nBLOCKS\n${blocks}0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${entities}0\nENDSEC\n0\nEOF\n`;
}
