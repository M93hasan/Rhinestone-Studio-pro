import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlacementAdapter } from './placementAdapter';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import type { OptimizationProgress, PlacementSettings, PlacementWorkerRequest } from '../types/studio';

const settings: PlacementSettings = {
  shapeId: 'heart',
  selectedSizeIds: ['ss6'],
  layoutMode: 'free-mix',
  gap: 0.4,
  edgeGap: 0.8,
  gapBasis: 'stone',
  step: 1.5,
  seed: 1,
};

type StartMsg = Extract<PlacementWorkerRequest, { type: 'START_OPTIMIZATION' }>;

class TestWorker extends EventTarget {
  static instances: TestWorker[] = [];
  terminated = false;
  request?: StartMsg;
  messages: PlacementWorkerRequest[] = [];
  constructor() {
    super();
    TestWorker.instances.push(this);
  }
  postMessage(request: PlacementWorkerRequest) {
    this.messages.push(request);
    if (request.type === 'START_OPTIMIZATION') {
      this.request = request;
    }
  }
  terminate() {
    this.terminated = true;
  }
  emitProgress(progress: OptimizationProgress) {
    this.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'OPTIMIZATION_PROGRESS', requestId: this.request?.requestId, progress },
      }),
    );
  }
  respond(result: unknown) {
    this.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'OPTIMIZATION_RESULT', requestId: this.request?.requestId, ok: true, result },
      }),
    );
  }
  respondError(error: string) {
    this.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'OPTIMIZATION_ERROR', requestId: this.request?.requestId, ok: false, error },
      }),
    );
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  TestWorker.instances = [];
});

describe('Worker hesaplama yönetimi', () => {
  it('eski sonuçları atar, son ayarı çalıştırır, CANCEL_OPTIMIZATION gönderir ve workerı yeniden kullanır', async () => {
    vi.stubGlobal('Worker', TestWorker);
    const adapter = new PlacementAdapter();
    const previous = adapter.runPreview(SHAPE_PRESETS[0], [STONE_SIZE_CATALOG[0]], settings);
    const rejected = expect(previous).rejects.toMatchObject({ name: 'AbortError' });
    const superseded = adapter.runPreview(SHAPE_PRESETS[0], [STONE_SIZE_CATALOG[0]], { ...settings, gap: 0.6 });
    const supersededRejection = expect(superseded).rejects.toMatchObject({ name: 'AbortError' });
    const next = adapter.runPreview(SHAPE_PRESETS[0], [STONE_SIZE_CATALOG[0]], { ...settings, gap: 0.8 });

    expect(TestWorker.instances).toHaveLength(1);
    expect(TestWorker.instances[0].request?.type).toBe('START_OPTIMIZATION');
    expect(TestWorker.instances[0].request?.settings.gap).toBe(0.4);
    expect(TestWorker.instances[0].messages.some((m) => m.type === 'CANCEL_OPTIMIZATION' && m.requestId === 1)).toBe(
      true,
    );

    const result = { stones: [], countsBySize: {}, totalStones: 0, elapsedMs: 1, isMockPreview: false };
    TestWorker.instances[0].respond(result);
    expect(TestWorker.instances[0].request?.settings.gap).toBe(0.8);
    TestWorker.instances[0].respond(result);

    await rejected;
    await supersededRejection;
    await expect(next).resolves.toEqual(result);
    expect(TestWorker.instances[0].terminated).toBe(false);

    const third = adapter.runPreview(SHAPE_PRESETS[0], [STONE_SIZE_CATALOG[0]], settings);
    TestWorker.instances[0].respond(result);
    await expect(third).resolves.toEqual(result);

    adapter.dispose();
    expect(TestWorker.instances[0].terminated).toBe(true);
  });

  it.each(['dense', 'maximum'] as const)('%s modunda ilerlemeyi iletir ve yeni ayarda beklemeden işçiyi yeniler', async (optimizationLevel) => {
    vi.stubGlobal('Worker', TestWorker);
    const adapter = new PlacementAdapter();
    const progressEvents: OptimizationProgress[] = [];

    const heavyJob = adapter.runPreview(SHAPE_PRESETS[1], [STONE_SIZE_CATALOG[0]], settings, {
      optimizationLevel,
      isExplicitOptimize: optimizationLevel === 'maximum',
      onProgress: (p) => progressEvents.push(p),
    });

    const firstWorker = TestWorker.instances[0];
    // Fonksiyonlar postMessage ile gönderilmemeli
    expect(firstWorker.request?.options).not.toHaveProperty('onProgress');
    expect(firstWorker.request?.options).not.toHaveProperty('shouldCancel');

    firstWorker.emitProgress({
      progressPercent: 50,
      currentVariant: 2,
      totalVariants: 4,
      initialStoneCount: 80,
      bestStoneCount: 110,
      bestCoveragePercent: 52.5,
      elapsedMs: 1200,
    });
    expect(progressEvents).toHaveLength(1);
    expect(progressEvents[0].bestStoneCount).toBe(110);

    // Yeni ayar gelince ağır worker sonlandırılır ve yeni worker açılır
    const heavyReject = expect(heavyJob).rejects.toMatchObject({ name: 'AbortError' });
    const nextJob = adapter.runPreview(SHAPE_PRESETS[1], [STONE_SIZE_CATALOG[0]], { ...settings, gap: 0.6 });
    expect(firstWorker.terminated).toBe(true);
    expect(TestWorker.instances).toHaveLength(2);

    TestWorker.instances[1].respondError('Test motor hatası');
    await heavyReject;
    await expect(nextJob).rejects.toThrow('Test motor hatası');
  });

  it('iptal edilen işçi OPTIMIZATION_ERROR döndürdüğünde sıradaki işi bekletmeden çalıştırır', async () => {
    vi.stubGlobal('Worker', TestWorker);
    const adapter = new PlacementAdapter();
    const first = adapter.runPreview(SHAPE_PRESETS[0], [STONE_SIZE_CATALOG[0]], settings);
    const firstReject = expect(first).rejects.toMatchObject({ name: 'AbortError' });
    const second = adapter.runPreview(SHAPE_PRESETS[0], [STONE_SIZE_CATALOG[0]], { ...settings, gap: 0.7 });

    const w = TestWorker.instances[0];
    expect(w.messages.some((m) => m.type === 'CANCEL_OPTIMIZATION' && m.requestId === 1)).toBe(true);
    w.respondError('Önceki hesaplama iptal edildi.');
    await firstReject;

    expect(w.request?.requestId).toBe(2);
    expect(w.request?.settings.gap).toBe(0.7);
    const secondResult = { stones: [], countsBySize: {}, totalStones: 0, elapsedMs: 1, isMockPreview: false };
    w.respond(secondResult);
    await expect(second).resolves.toEqual(secondResult);
  });

  it('worker başlatma hatasını kullanıcıya iletir', async () => {
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          throw new Error('worker unavailable');
        }
      },
    );
    await expect(new PlacementAdapter().runPreview(SHAPE_PRESETS[0], [STONE_SIZE_CATALOG[0]], settings)).rejects.toThrow(
      'worker unavailable',
    );
  });
});


it('restarts a worker that never acknowledges cancellation', async()=>{
  vi.useFakeTimers();
  vi.stubGlobal('Worker',TestWorker);
  const adapter=new PlacementAdapter();
  try {
    const run=()=>adapter.runPreview(SHAPE_PRESETS[0],[STONE_SIZE_CATALOG[0]],settings);
    const cancelled=expect(run()).rejects.toMatchObject({name:'AbortError'});
    const latest=run();
    await cancelled;
    vi.advanceTimersByTime(351);
    expect(TestWorker.instances[0].terminated).toBe(true);
    TestWorker.instances[1].respond({totalStones:3});
    expect(await latest).toMatchObject({totalStones:3});
  } finally { adapter.dispose(); vi.useRealTimers(); }
});
