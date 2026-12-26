import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlacementAdapter } from './placementAdapter';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import type { PlacementSettings, PlacementWorkerRequest } from '../types/studio';

const settings: PlacementSettings = { shapeId:'heart', selectedSizeIds:['ss6'], layoutMode:'natural-mixed',
  gap:0.4, edgeGap:0.8, gapBasis:'stone', step:1.5, seed:1 };

class TestWorker extends EventTarget {
  static instances: TestWorker[] = [];
  terminated = false;
  request?: PlacementWorkerRequest;
  constructor() { super(); TestWorker.instances.push(this); }
  postMessage(request: PlacementWorkerRequest) { this.request = request; }
  terminate() { this.terminated = true; }
  respond(result: unknown) {
    this.dispatchEvent(new MessageEvent('message', {data:{requestId:this.request?.requestId, ok:true, result}}));
  }
}
afterEach(() => { vi.unstubAllGlobals(); TestWorker.instances = []; });

describe('Worker hesaplama yönetimi', () => {
  it('yeni ayar gelince önceki hesabı iptal eder ve yeni sonucu gösterir', async () => {
    vi.stubGlobal('Worker', TestWorker);
    const adapter = new PlacementAdapter();
    const previous = adapter.runPreview(SHAPE_PRESETS[0], [STONE_SIZE_CATALOG[0]], settings);
    const rejected = expect(previous).rejects.toMatchObject({name:'AbortError'});
    const next = adapter.runPreview(SHAPE_PRESETS[0], [STONE_SIZE_CATALOG[0]], {...settings, gap:0.8});
    expect(TestWorker.instances[0].terminated).toBe(true);
    expect(TestWorker.instances[1].request?.settings.gap).toBe(0.8);
    const result = {stones:[], countsBySize:{}, totalStones:0, elapsedMs:1, isMockPreview:false};
    TestWorker.instances[1].respond(result);
    await rejected;
    await expect(next).resolves.toEqual(result);
    expect(TestWorker.instances[1].terminated).toBe(true);
  });

  it('worker başlatma hatasını kullanıcıya iletir', async () => {
    vi.stubGlobal('Worker', class { constructor() { throw new Error('worker unavailable'); } });
    await expect(new PlacementAdapter().runPreview(SHAPE_PRESETS[0], [STONE_SIZE_CATALOG[0]], settings))
      .rejects.toThrow('worker unavailable');
  });
});
