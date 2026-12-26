import { calculatePlacement } from './realPlacement';
import type {
  PlacementResult, PlacementSettings, PlacementWorkerRequest, PlacementWorkerResponse,
  ShapePreset, StoneSizeSpec,
} from '../types/studio';

/** Runs one calculation at a time; newer settings cancel obsolete work. */
export class PlacementAdapter {
  private worker: Worker | null = null;
  private cancelPending: (() => void) | null = null;
  private latestRequestId = 0;

  public runPreview(shape: ShapePreset, sizes: StoneSizeSpec[], settings: PlacementSettings): Promise<PlacementResult> {
    this.dispose();
    const requestId = ++this.latestRequestId;
    if (typeof Worker === 'undefined') {
      return Promise.resolve().then(() => calculatePlacement(shape, sizes, settings));
    }

    return new Promise((resolve, reject) => {
      let worker: Worker;
      try {
        worker = new Worker(new URL('../workers/placement.worker.ts', import.meta.url), { type: 'module' });
      } catch (error) {
        reject(error instanceof Error ? error : new Error('Hesaplama işçisi başlatılamadı.'));
        return;
      }
      this.worker = worker;
      const cleanup = () => {
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
        worker.terminate();
        if (this.worker === worker) {
          this.worker = null;
          this.cancelPending = null;
        }
      };
      const handleMessage = (event: MessageEvent<PlacementWorkerResponse>) => {
        if (event.data.requestId !== requestId) return;
        cleanup();
        if (event.data.ok && event.data.result) resolve(event.data.result);
        else reject(new Error(event.data.error ?? 'Yerleşim hesaplaması başarısız oldu.'));
      };
      const handleError = (event: ErrorEvent) => {
        cleanup();
        reject(new Error(event.message || 'Hesaplama işçisi beklenmedik şekilde durdu.'));
      };
      this.cancelPending = () => {
        cleanup();
        reject(new DOMException('Önceki hesaplama iptal edildi.', 'AbortError'));
      };
      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleError);
      const payload: PlacementWorkerRequest = { requestId, shape, sizes, settings };
      try {
        worker.postMessage(payload);
      } catch (error) {
        cleanup();
        reject(error instanceof Error ? error : new Error('Hesaplama başlatılamadı.'));
      }
    });
  }

  public dispose() {
    this.cancelPending?.();
    this.worker?.terminate();
    this.worker = null;
    this.cancelPending = null;
  }
}
