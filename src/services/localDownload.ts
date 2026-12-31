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
  // Keep ambiguous handoffs separate, without persisting or transmitting file data.
  const pending = new Map<string, {text:string; license:string; until:number}>();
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
      let requestId: string | undefined;
      let updated: EvaluatedLicense;
      if (mode === 'cloudflare') {
        const now = Date.now();
        for (const [id, entry] of pending) {
          if (entry.until <= now) pending.delete(id);
          else if (entry.license === license.id && entry.text === file.text) requestId = id;
        }
        const retrying = requestId !== undefined;
        if (!requestId) {
          if (pending.size >= 4) throw Error('Bekleyen indirmeleri tekrar deneyin veya 90 saniye bekleyin.');
          const id = crypto.randomUUID();
          requestId = id;
          pending.set(id, {text:file.text, license:license.id, until:now+90_000});
          window.setTimeout(() => pending.delete(id), 90_000);
        }
        const response = await fetch('/api/export/authorize', {
          method:'POST', headers:{'Idempotency-Key':requestId,'X-License-Id':license.id}, signal:AbortSignal.timeout(15000),
        });
        const data = await response.json() as {license?:EvaluatedLicense;error?:string};
        if (!response.ok || data.license?.id !== license.id) {
          if (!retrying && response.status >= 400 && response.status < 500) pending.delete(requestId);
          throw new Error(data.error || 'İndirme hakkı doğrulanamadı.');
        }
        updated = data.license;
      } else {
        updated = await consumeOneDownload(mode, license.licenseKey);
      }
      link.click();
      if (requestId) pending.delete(requestId);
      return {updated, filename:file.filename};
    } finally {
      busy = false;
      link?.remove();
      if (url) window.setTimeout(URL.revokeObjectURL.bind(URL), 1000, url);
    }
  };
}
