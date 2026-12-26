import { generateMockPreview } from './mockPreviewGenerator';
import type {
  PlacementResult,
  PlacementSettings,
  PlacementWorkerRequest,
  PlacementWorkerResponse,
  ShapePreset,
  StoneSizeSpec,
} from '../types/studio';

/**
 * Arayüz ile yerleşim hesaplaması arasındaki adaptör katmanı.
 * Şu an örnek (mock) Web Worker kullanır; entegrasyon aşamasında
 * Codex'in `engine/` modülüne bağlanacaktır.
 */
export class PlacementAdapter {
  private worker: Worker | null = null;
  private latestRequestId = 0;

  private ensureWorker(): Worker | null {
    if (typeof Worker === 'undefined') {
      return null;
    }
    if (!this.worker) {
      this.worker = new Worker(
        new URL('../workers/mockPlacement.worker.ts', import.meta.url),
        { type: 'module' },
      );
    }
    return this.worker;
  }

  public runPreview(
    shape: ShapePreset,
    sizes: StoneSizeSpec[],
    settings: PlacementSettings,
  ): Promise<PlacementResult> {
    const requestId = ++this.latestRequestId;
    const worker = this.ensureWorker();

    if (!worker) {
      return new Promise((resolve, reject) => {
        try {
          resolve(generateMockPreview(shape, sizes, settings));
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Önizleme hesaplanamadı.'));
        }
      });
    }

    return new Promise((resolve, reject) => {
      const handleMessage = (event: MessageEvent<PlacementWorkerResponse>) => {
        if (event.data.requestId !== requestId) return;
        cleanup();
        if (event.data.ok && event.data.result) {
          resolve(event.data.result);
        } else {
          reject(new Error(event.data.error ?? 'Yerleşim hesaplaması başarısız oldu.'));
        }
      };

      const handleError = (event: ErrorEvent) => {
        cleanup();
        reject(new Error(event.message || 'Hesaplama işçisi beklenmedik şekilde durdu.'));
      };

      const cleanup = () => {
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
      };

      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleError);

      const payload: PlacementWorkerRequest = {
        requestId,
        shape,
        sizes,
        settings,
      };
      worker.postMessage(payload);
    });
  }

  public dispose() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}
