import type { StudioRegionLayer } from './layersAndRegions';
import { MAX_CUT_EXPORT_STONES } from './exportLimits';
import { validAxis } from './gradientAxis';
import { checkClearances } from '../../engine/clearance.mjs';
import { checkBoundaries } from './boundaryCheck';
import { computeActualRatios, computePlacementMetrics } from './placementMetrics';
import { getNormalizedTargetRatios } from './ratioUtils';
import { LAYOUT_MODES } from '../data/presets';
import { validStoneSize } from './stoneCatalog';
import type { PlacementResult, PlacementSettings, PreviewDisplayMode, ShapePreset, StoneSizeSpec } from '../types/studio';

export const MAX_PROJECT_BYTES = 10 * 1024 * 1024;
export type DxfSource = { text: string; fileName: string; scale: number; selectedLayers: string[] };
export type Project = {
  regions?: StudioRegionLayer[];
  shape: ShapePreset;
  settings: PlacementSettings;
  catalog: StoneSizeSpec[];
  result: PlacementResult;
  rawDxfSource: DxfSource | null;
  displayMode?: PreviewDisplayMode;
  manualEdits?: boolean;
};
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const number = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const string = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length <= max;
const point = (v: unknown) => object(v) && number(v.x, -1e7, 1e7) && number(v.y, -1e7, 1e7);
const strings = (v: unknown) => Array.isArray(v) && v.length <= 1000 && v.every(x => string(x, 5000));
const fail = (): never => { throw new Error('Geçersiz veya desteklenmeyen proje dosyası.'); };

export function serializeProject(project: Project): string {
  // Preserve chosen colours (including distinct mosaic colours at the same diameter),
  // while disambiguating when two different diameters share the exact same colour.
  const used = new Set(project.result.stones.map(s => s.sizeId));
  const key = (s: StoneSizeSpec | PlacementResult['stones'][number]) =>
    JSON.stringify([s.form ?? 'round', s.width, s.height, s.stoneDiameter]);
  const colorById = new Map<string, string>();
  const ownerByColor = new Map<string, string>();
  let index = 0;
  const catalog = project.catalog.map(size => {
    if (!used.has(size.id)) return size;
    const diameter = key(size);
    let colorHex = size.colorHex;
    const existingOwner = ownerByColor.get(colorHex.toLowerCase());
    if (existingOwner && existingOwner !== diameter) {
      while (ownerByColor.has(colorHex.toLowerCase())) {
        colorHex = '#' + ((0x2563eb + index++ * 0x9e3779) & 0xffffff).toString(16).padStart(6, '0');
      }
    }
    ownerByColor.set(colorHex.toLowerCase(), diameter);
    colorById.set(size.id, colorHex);
    return { ...size, colorHex };
  });
  const stones = project.result.stones.map(s => ({ ...s, colorHex: colorById.get(s.sizeId) ?? s.colorHex }));
  const json = JSON.stringify({
    format: 'rhinestone-studio-project',
    version: 1,
    ...project,
    catalog,
    result: { ...project.result, stones },
  });
  if (new Blob([json]).size > MAX_PROJECT_BYTES) throw new Error('Proje dosyası 10 MB sınırını aşıyor.');
  return json;
}

export function parseProject(text: string): Project {
  if (new Blob([text]).size > MAX_PROJECT_BYTES) throw new Error('Proje dosyası 10 MB sınırını aşıyor.');
  let data: unknown;
  try { data = JSON.parse(text); } catch { return fail(); }
  if (!object(data) || data.format !== 'rhinestone-studio-project' || data.version !== 1 || (data.manualEdits !== undefined && typeof data.manualEdits !== 'boolean')) return fail();
  const s = data.shape, p = data.settings, c = data.catalog, r = data.result, d = data.rawDxfSource;
  if (!object(s) || !object(p) || !Array.isArray(c) || !object(r) || c.length < 1 || c.length > 150 || !c.every(validStoneSize) || new Set(c.map(x => x.id)).size !== c.length) return fail();
  const catalog = (c as StoneSizeSpec[]);
  let vertices = 0;
  const ring = (v: unknown) => { if (!Array.isArray(v) || v.length > 20000 || !v.every(point)) return false; vertices += v.length; return true; };
  const rings = (v: unknown) => Array.isArray(v) && v.length <= 1000 && v.every(ring);
  const metadata = (x: Record<string, unknown>) => (x.layer === undefined || string(x.layer)) && (x.colorNumber === undefined || number(x.colorNumber, 0, 1000000)) && (x.strokeHex === undefined || string(x.strokeHex, 100));
  const components = (v: unknown) => Array.isArray(v) && v.length <= 1000 && v.every(x => object(x) && metadata(x) && ring(x.outer) && rings(x.holes));
  const paths = (v: unknown) => Array.isArray(v) && v.length <= 1000 && v.every(x => object(x) && metadata(x) && ring(x.points));
  if ((s.importWarning !== undefined && !string(s.importWarning, 5000)) || (s.importWarnings !== undefined && !strings(s.importWarnings)) || (s.importIssues !== undefined && !strings(s.importIssues)) || (s.unitlessDxf !== undefined && typeof s.unitlessDxf !== 'boolean') || !string(s.name) || !string(s.description, 2000) || typeof s.hasHoles !== 'boolean' || !ring(s.outer) || !rings(s.holes) || (s.extraComponents !== undefined && !components(s.extraComponents)) || (s.detailContours !== undefined && !paths(s.detailContours)) || (s.openPaths !== undefined && !paths(s.openPaths)) || (s.layers !== undefined && !strings(s.layers)) || (s.auxMarks !== undefined && (!Array.isArray(s.auxMarks) || s.auxMarks.length > 1000 || !s.auxMarks.every(x => object(x) && point(x.point) && (x.kind === 'point' || ((x.kind === 'text' || x.kind === 'mtext') && string(x.text, 5000) && number(x.heightMm, 0, 1e7) && number(x.rotationDeg, -360000, 360000)))))) || vertices > 20000 || !number(s.widthMm, 0.001, 1e7) || !number(s.heightMm, 0.001, 1e7) || (s.isOpen !== undefined && typeof s.isOpen !== 'boolean') || (s.sourceFormat !== undefined && !['preset','svg','dxf'].includes(String(s.sourceFormat)))) return fail();
  // Preserve saved coordinates. Only future recalculations use the remaining mixed mode.
  if (p.layoutMode === 'natural-sparse' || p.layoutMode === 'natural-mixed') {
    p.layoutMode = 'free-mix';
  }
  const ids = new Set(catalog.map(x => x.id));
  if (!Array.isArray(p.selectedSizeIds) || p.selectedSizeIds.length < 1 || p.selectedSizeIds.length > 150 || !p.selectedSizeIds.every(x => typeof x === 'string' && ids.has(x)) || new Set(p.selectedSizeIds).size !== p.selectedSizeIds.length || !LAYOUT_MODES.some(m => m.available && m.id === p.layoutMode) || (s.isOpen === true && p.layoutMode !== 'line' && p.layoutMode !== 'double-line' && p.layoutMode !== 'multi-line') || (p.lineSizeId !== undefined && (typeof p.lineSizeId !== 'string' || !ids.has(p.lineSizeId))) || !number(p.gap,0,10) || !number(p.edgeGap,0,15) || !number(p.step,0.5,4) || !number(p.seed,1,2147483647) || !Number.isInteger(p.seed) || !number(p.density ?? 100,10,100) || !number(p.lineOffset ?? 0,-15,15) || !['stone','hole'].includes(String(p.gapBasis))) return fail();
  if (p.gradientAxis !== undefined && !validAxis(p.gradientAxis)) return fail();
  const optionalNumber = (key: string, min: number, max: number) => p[key] === undefined || number(p[key], min, max);
  const optionalChoice = (key: string, values: string[]) => p[key] === undefined || (typeof p[key] === 'string' && values.includes(p[key] as string));
  if (p.sizeCounts !== undefined && (!object(p.sizeCounts) ||
    !Object.entries(p.sizeCounts).every(([id,n])=>ids.has(id) && number(n,0,20000) && Number.isInteger(n)) ||
    (Object.values(p.sizeCounts) as number[]).reduce((sum,n)=>sum+n,0)>20000)) return fail();
  if (!optionalChoice('regionThird',['natural-mixed','grid','honeycomb'])) return fail();
  if (!optionalNumber('waveAmplitude',0,20) || !optionalNumber('waveLength',2,100) || !optionalNumber('multiLineRows',1,5) || (p.multiLineRows !== undefined && !Number.isInteger(p.multiLineRows)) || !optionalNumber('regionSplit',10,90) || !optionalChoice('regionAxis',['vertical','horizontal']) || !optionalChoice('regionFirst',['natural-mixed','grid','honeycomb']) || !optionalChoice('regionSecond',['natural-mixed','grid','honeycomb']) || !optionalNumber('dispersion',0,100) || !optionalNumber('startDensity',0,100) || !optionalNumber('endDensity',0,100) || !optionalNumber('diagonalAngle',-90,90) || !optionalNumber('rowGap',0,10) || !optionalNumber('ringGap',0,10) || !optionalNumber('centerOffsetX',-50,50) || !optionalNumber('centerOffsetY',-50,50) || !optionalNumber('doubleLineOffset',0,10) || !optionalChoice('gradientDirection',['right','left','up','down']) || !optionalChoice('radialDirection',['uniform','center-dense','edge-dense']) || !optionalChoice('doubleLineSide',['both','left','right']) || !optionalChoice('borderFillType',['natural-mixed','grid','honeycomb']) || !optionalChoice('optimizationLevel',['quick','balanced','dense','maximum','ultra']) || !optionalChoice('ratioMode',['strict','balanced','density','free-fill']) || (p.borderSizeId !== undefined && (typeof p.borderSizeId !== 'string' || !ids.has(p.borderSizeId))) || (p.fillSizeId !== undefined && (typeof p.fillSizeId !== 'string' || !ids.has(p.fillSizeId))) || (p.sizeRatios !== undefined && (!object(p.sizeRatios) || !Object.entries(p.sizeRatios).every(([k, v]) => ids.has(k) && number(v, 0, 100))))) return fail();
  if (data.displayMode !== undefined && !['realistic', 'technical', 'holes', 'both'].includes(String(data.displayMode))) return fail();
  if (!Array.isArray(r.stones) || r.stones.length > MAX_CUT_EXPORT_STONES || r.stones.length * vertices > 20000000) return fail();
  if (p.spreadLarge !== undefined && typeof p.spreadLarge !== 'boolean') return fail();
  if (p.contourSizeId !== undefined && (typeof p.contourSizeId !== 'string' || !ids.has(p.contourSizeId))) return fail();
  const selected = new Set(p.selectedSizeIds as string[]);
  if (typeof p.contourSizeId === 'string') selected.add(p.contourSizeId);
  const regions:StudioRegionLayer[]=[];
  if (data.regions !== undefined) {
    if (!Array.isArray(data.regions) || data.regions.length>1000) return fail();
    const regionIds=new Set<string>();
    for (const layer of data.regions) {
      if (!object(layer) || !string(layer.id) || regionIds.has(layer.id) || !string(layer.name) ||
          typeof layer.visible!=='boolean' || typeof layer.locked!=='boolean' ||
          !LAYOUT_MODES.some(m=>m.id===layer.layoutMode && m.available) ||
          !Array.isArray(layer.selectedSizeIds) || !layer.selectedSizeIds.length ||
          layer.selectedSizeIds.length>catalog.length ||
          !layer.selectedSizeIds.every(id=>typeof id==='string' && ids.has(id))) return fail();
      const bounds=layer.boundsPct;
      if (!object(bounds) || !['x0','x1','y0','y1'].every(k=>number(bounds[k],0,100))) return fail();
      if (layer.sizeRatios!==undefined && (!object(layer.sizeRatios) ||
          !Object.entries(layer.sizeRatios).every(([id,n])=>ids.has(id) && number(n,0,100)))) return fail();
      regionIds.add(layer.id);
      regions.push(layer as unknown as StudioRegionLayer);
      for (const id of layer.selectedSizeIds) selected.add(id);
    }
  }
  const map = new Map(catalog.map(x => [x.id,x]));
  const stones = r.stones.map((v, index) => {
    if (!object(v) || !point(v) || typeof v.sizeId !== 'string' || (!selected.has(v.sizeId) && v.manual !== true)) return fail();
    const size = map.get(v.sizeId); if (!size) return fail();
    const groupId = v.manual && typeof v.groupId==='string' && /^group:[0-9:]+$/.test(v.groupId) && v.groupId.length<80 ? v.groupId : undefined;
    if (v.angle!==undefined && !number(v.angle,0,360)) return fail();
    const contour=v.contour===true && (v.sizeId===p.contourSizeId || p.layoutMode==='border-fill');
    return { ...(typeof v.angle==="number"?{angle:v.angle}:{}), ...(contour?{contour:true}:{}), ...(groupId ? {groupId} : {}), ...((v.manual || regions.length) && v.locked===true ? {locked:true} : {}), ...(v.manual === true ? {manual:true} : {}), id: `${size.id}-${index + 1}`, x: v.x as number, y: v.y as number, sizeId: size.id, form:size.form,width:size.width,height:size.height, ssCode: size.ssCode, stoneDiameter: size.stoneDiameter, holeDiameter: size.holeDiameter, colorHex: size.colorHex };
  });
  if (d !== null && d !== undefined && (!object(d) || !string(d.text, MAX_PROJECT_BYTES) || !string(d.fileName) || !number(d.scale, 0.000001, 1e7) || !strings(d.selectedLayers))) return fail();
  const shape = { ...s, id: 'custom-svg' } as unknown as ShapePreset;
  const settings = { ...p, shapeId: 'custom-svg', density: p.density ?? 100, lineOffset: p.lineOffset ?? 0 } as unknown as PlacementSettings;
  for (const stone of stones) selected.add(stone.sizeId);
  const selectedSizes = catalog.filter(s => selected.has(s.id));
  const countsBySize: Record<string, number> = Object.fromEntries([...selected].map(id => [id, 0]));
  for (const stone of stones) countsBySize[stone.sizeId]++;
  const actualRatios = computeActualRatios(countsBySize, selectedSizes, stones.length);
  const targets = settings.layoutMode === "free-mix" ? settings.sizeCounts ?? settings.sizeRatios : settings.sizeRatios;
  const targetRatios = targets
    ? getNormalizedTargetRatios(targets, p.selectedSizeIds as string[])
    : undefined;
  const clearance = checkClearances(stones, { stoneGap: settings.gap, holeGap: settings.gap, maxExamples: 0 });
  const boundary = settings.layoutMode === 'line' || settings.layoutMode === 'double-line' || settings.layoutMode === 'multi-line' ? undefined : checkBoundaries(shape, stones, settings.edgeGap);
  const metrics = computePlacementMetrics({
    shape,
    stones,
    sizes: selectedSizes,
    settings,
    countsBySize,
    targetRatios,
    actualRatios,
    clearance,
    boundary,
    elapsedMs: typeof r.elapsedMs === 'number' && Number.isFinite(r.elapsedMs) ? r.elapsedMs : 0,
    initialStoneCount: stones.length,
    completedVariants: 1,
  });
  const result: PlacementResult = {
    stones,
    countsBySize,
    totalStones: stones.length,
    elapsedMs: metrics.elapsedMs,
    isMockPreview: false,
    targetRatios,
    actualRatios,
    clearance,
    boundary,
    metrics,
    valid: clearance.stone.violations === 0 && clearance.hole.violations === 0 && (!boundary || (boundary.stoneViolations === 0 && boundary.holeViolations === 0)),
    optimizationLevel: settings.optimizationLevel,
    ratioMode: settings.ratioMode,
    warningMessage: 'Yerleşim ve kesim için gerçek taş çapları kullanılır.',
  };
  return {
    ...(regions.length ? {regions} : {}),
    shape,
    settings,
    catalog,
    result,
    rawDxfSource: (d ?? null) as DxfSource | null,
    displayMode: data.displayMode as PreviewDisplayMode | undefined,
    manualEdits: data.manualEdits !== false,
  };
}

