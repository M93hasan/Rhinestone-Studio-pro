import { calculatePlacement } from './realPlacement';
import type {
  PlacementResult, PlacementSettings, PlacementWorkerRequest, PlacementWorkerResponse,
  ShapePreset, StoneSizeSpec,
} from '../types/studio';

type Job = {
  payload: PlacementWorkerRequest;
  resolve: (result: PlacementResult) => void;
  reject: (reason: Error) => void;
  cancelled: boolean;
};

/** A persistent Worker runs one job and retains only the latest pending settings. */
export class PlacementAdapter {
  private worker: Worker | null = null;
  private active: Job | null = null;
  private queued: Job | null = null;
  private latestRequestId = 0;

  private cancel(job: Job | null) {
    if (job && !job.cancelled) {
      job.cancelled = true;
      job.reject(new DOMException('Önceki hesaplama iptal edildi.', 'AbortError'));
    }
  }

  private resetWorker() {
    this.worker?.terminate();
    this.worker = null;
  }

  private start(job: Job) {
    try {
      if (!this.worker) {
        const worker = new Worker(new URL('../workers/placement.worker.ts', import.meta.url), {type:'module'});
        this.worker = worker;
        worker.addEventListener('message', (event: MessageEvent<PlacementWorkerResponse>) => {
          if (this.worker !== worker || !this.active || event.data.requestId !== this.active.payload.requestId) return;
          const finished = this.active;
          this.active = null;
          if (!finished.cancelled) {
            if (event.data.ok && event.data.result) finished.resolve(event.data.result);
            else finished.reject(new Error(event.data.error ?? 'Yerleşim hesaplaması başarısız oldu.'));
          }
          const next = this.queued;
          this.queued = null;
          if (next) this.start(next);
        });
        worker.addEventListener('error', (event: ErrorEvent) => {
          if (this.worker !== worker) return;
          const details = [event.message, event.filename && `${event.filename}:${event.lineno}`].filter(Boolean).join(' — ');
          const error = new Error(details || 'Hesaplama işçisi beklenmedik şekilde durdu.');
          if (this.active && !this.active.cancelled) this.active.reject(error);
          if (this.queued && !this.queued.cancelled) this.queued.reject(error);
          this.active = null;
          this.queued = null;
          this.resetWorker();
        });
      }
      this.active = job;
      this.worker.postMessage(job.payload);
    } catch (error) {
      this.active = null;
      this.resetWorker();
      if (!job.cancelled) job.reject(error instanceof Error ? error : new Error('Hesaplama başlatılamadı.'));
    }
  }

  public runPreview(shape: ShapePreset, sizes: StoneSizeSpec[], settings: PlacementSettings): Promise<PlacementResult> {
    const requestId = ++this.latestRequestId;
    if (typeof Worker === 'undefined') return Promise.resolve().then(() => calculatePlacement(shape, sizes, settings));
    return new Promise((resolve, reject) => {
      const job: Job = {payload:{requestId, shape, sizes, settings}, resolve, reject, cancelled:false};
      if (this.active) {
        this.cancel(this.active);
        this.cancel(this.queued);
        this.queued = job;
      } else this.start(job);
    });
  }

  public dispose() {
    this.cancel(this.active);
    this.cancel(this.queued);
    this.active = null;
    this.queued = null;
    this.resetWorker();
  }
}
