import { runPlacementAsync } from './realPlacement';
import type {
  OptimizationProgress,
  OptimizationRunOptions,
  PlacementResult,
  PlacementSettings,
  PlacementWorkerRequest,
  PlacementWorkerResponse,
  ShapePreset,
  StoneSizeSpec,
} from '../types/studio';

export interface RunPreviewOptions extends OptimizationRunOptions {
  onProgress?: (progress: OptimizationProgress) => void;
}

type StartPayload = Extract<PlacementWorkerRequest, { type: 'START_OPTIMIZATION' }>;

type Job = {
  payload: StartPayload;
  resolve: (result: PlacementResult) => void;
  reject: (reason: Error) => void;
  onProgress?: (progress: OptimizationProgress) => void;
  cancelled: boolean;
  isHeavy: boolean;
};

/** A persistent Worker runs one job, streams progress, supports cancellation, and terminates hung heavy jobs when superseded. */
export class PlacementAdapter {
  private worker: Worker | null = null;
  private active: Job | null = null;
  private queued: Job | null = null;
  private watchdog?: ReturnType<typeof setTimeout>;
  private latestRequestId = 0;

  private isHeavyJob(options?: OptimizationRunOptions): boolean {
    return (
      options?.isExplicitOptimize === true ||
      options?.optimizationLevel === 'maximum' ||
      options?.optimizationLevel === 'ultra'
    );
  }

  private sendCancel(requestId: number) {
    try {
      const msg: PlacementWorkerRequest = { type: 'CANCEL_OPTIMIZATION', requestId };
      this.worker?.postMessage(msg);
    } catch {
      // Ignore postMessage failures when worker is already terminated.
    }
  }

  private cancel(job: Job | null, notifyWorker = false) {
    if (job && !job.cancelled) {
      job.cancelled = true;
      if (notifyWorker) {
        this.sendCancel(job.payload.requestId);
      }
      job.reject(new DOMException('Önceki hesaplama iptal edildi.', 'AbortError'));
    }
  }

  private resetWorker() {
    clearTimeout(this.watchdog); this.watchdog = undefined;
    this.worker?.terminate();
    this.worker = null;
  }

  private start(job: Job) {
    try {
      if (!this.worker) {
        const worker = new Worker(new URL('../workers/placement.worker.ts', import.meta.url), { type: 'module' });
        this.worker = worker;
        worker.addEventListener('message', (event: MessageEvent<PlacementWorkerResponse>) => {
          const data = event.data;
          if (this.worker !== worker || !this.active || data.requestId !== this.active.payload.requestId) {
            return;
          }

          if (data.type === 'OPTIMIZATION_PROGRESS') {
            if (!this.active.cancelled) {
              this.active.onProgress?.(data.progress);
            }
            return;
          }

          clearTimeout(this.watchdog); this.watchdog = undefined;
          const finished = this.active;
          this.active = null;
          if (!finished.cancelled) {
            if ((data.type === 'OPTIMIZATION_RESULT' || (data as { ok?: boolean }).ok) && 'result' in data && data.result) {
              finished.resolve(data.result);
            } else {
              const errMsg = 'error' in data ? data.error : undefined;
              finished.reject(new Error(errMsg ?? 'Yerleşim hesaplaması başarısız oldu.'));
            }
          }
          const next = this.queued;
          this.queued = null;
          if (next) this.start(next);
        });
        worker.addEventListener('error', (event: ErrorEvent) => {
          if (this.worker !== worker) return;
          const details = [event.message, event.filename && `${event.filename}:${event.lineno}`]
            .filter(Boolean)
            .join(' — ');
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
      if (!job.cancelled) {
        job.reject(error instanceof Error ? error : new Error('Hesaplama başlatılamadı.'));
      }
    }
  }

  public runPreview(
    shape: ShapePreset,
    sizes: StoneSizeSpec[],
    settings: PlacementSettings,
    options?: RunPreviewOptions,
  ): Promise<PlacementResult> {
    const requestId = ++this.latestRequestId;
    const serializableOptions: OptimizationRunOptions | undefined = options
      ? {
          optimizationLevel: options.optimizationLevel,
          ratioMode: options.ratioMode,
          timeBudgetMs: options.timeBudgetMs,
          maxVariants: options.maxVariants,
          initialStoneCount: options.initialStoneCount,
          isExplicitOptimize: options.isExplicitOptimize,
        }
      : undefined;

    if (typeof Worker === 'undefined') {
      return Promise.resolve().then(() =>
        runPlacementAsync(shape, sizes, settings, {
          ...serializableOptions,
          onProgress: (p) => {
            if (requestId === this.latestRequestId) {
              options?.onProgress?.(p);
            }
          },
          shouldCancel: () => requestId !== this.latestRequestId,
        }),
      );
    }

    const payload: StartPayload = {
      type: 'START_OPTIMIZATION',
      requestId,
      shape,
      sizes,
      settings,
      options: serializableOptions,
    };

    return new Promise((resolve, reject) => {
      const isHeavy = this.isHeavyJob(serializableOptions) ||
        (settings.layoutMode === 'free-mix' && serializableOptions?.optimizationLevel === 'dense');
      const job: Job = {
        payload,
        resolve,
        reject,
        onProgress: options?.onProgress,
        cancelled: false,
        isHeavy,
      };
      if (this.active) {
        const activeWasHeavy = this.active.isHeavy;
        this.cancel(this.active, true);
        this.cancel(this.queued, false);
        if (activeWasHeavy) {
          // Immediately terminate and recreate Worker to stop long-running synchronous optimization.
          this.active = null;
          this.queued = null;
          this.resetWorker();
          this.start(job);
        } else {
          this.queued = job;
          // Synchronous code may never process the cancellation message.
          if (!this.watchdog) this.watchdog = setTimeout(() => {
            this.watchdog = undefined;
            const next = this.queued;
            if (!this.active?.cancelled || !next) return;
            this.active = this.queued = null;
            this.resetWorker();
            this.start(next);
          }, 350);
        }
      } else {
        this.start(job);
      }
    });
  }

  public cancelCurrent(terminateWorker = true): void {
    this.latestRequestId++;
    if (this.active) {
      this.cancel(this.active, true);
      this.active = null;
    }
    if (this.queued) {
      this.cancel(this.queued, false);
      this.queued = null;
    }
    if (terminateWorker) {
      this.resetWorker();
    }
  }

  public dispose() {
    this.cancelCurrent(true);
  }
}
