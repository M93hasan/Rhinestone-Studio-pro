import type { EvaluatedLicense, BackendMode } from '../types/license';
import type { PlacedStone, ShapePreset } from '../types/studio';
import { checkBoundaries } from './boundaryCheck';
import { buildCutDxfExport } from './dxfExport';
import { buildCutSvgExport } from './svgExport';
import { consumeOneDownload } from './licenseClient';

export type CutFormat = 'dxf' | 'svg';

export function prepareFile(format: CutFormat, stones: PlacedStone[], shape: ShapePreset,
  gap: number, edgeGap: number | null) {
  // Open/line layouts intentionally straddle their reference path.
  if (edgeGap !== null) {
    const b = checkBoundaries(shape, stones, edgeGap);
    if (!Number.isFinite(edgeGap) || edgeGap < 0 || b.holeViolations || b.stoneViolations)
      throw new Error('Taş veya delik sınırı ihlali var.');
  }
  const file = format === 'dxf'
    ? buildCutDxfExport(stones, shape.name, { shape, includeReference: true, gap })
    : buildCutSvgExport(stones, shape.name, 1, gap);
  return { filename: file.filename, text: 'dxfText' in file ? file.dxfText : file.svgText,
    type: format === 'dxf' ? 'application/dxf' : 'image/svg+xml' };
}

export function createDownloader() {
  let busy = false;
  let retry: {text:string; license:string; id:string; until:number} | undefined;
  return async (prepare: () => ReturnType<typeof prepareFile>, mode: BackendMode, license: EvaluatedLicense) => {
    if (busy) return;
    busy = true;
    let url: string | undefined;
    let link: HTMLAnchorElement | undefined;
    try {
      const file = prepare();
      link = document.createElement('a');
      url = URL.createObjectURL(new Blob([file.text], {type: file.type + ';charset=utf-8'}));
      link.href = url;
      link.download = file.filename;
      document.body.appendChild(link);
      let updated: EvaluatedLicense;
      if (mode === 'cloudflare') {
        if (!retry || retry.text !== file.text || retry.license !== license.id || retry.until <= Date.now()) {
          retry = {text:file.text, license:license.id, id:crypto.randomUUID(), until:Date.now()+90_000};
        }
        const response = await fetch('/api/export/authorize', {
          method:'POST', headers:{'Idempotency-Key':retry.id,'X-License-Id':license.id}, signal:AbortSignal.timeout(15000),
        });
        const data = await response.json() as {license?:EvaluatedLicense;error?:string};
        if (!response.ok || data.license?.id !== license.id)
          throw new Error(data.error || 'İndirme hakkı doğrulanamadı.');
        updated = data.license;
      } else {
        updated = await consumeOneDownload(mode, license.licenseKey);
      }
      link.click();
      retry = undefined;
      return {updated, filename:file.filename};
    } finally {
      busy = false;
      link?.remove();
      if (url) window.setTimeout(URL.revokeObjectURL.bind(URL), 1000, url);
    }
  };
}
