import { runPlacementAsync } from '../services/realPlacement';
import type { PlacementWorkerRequest, PlacementWorkerResponse } from '../types/studio';

const cancelledRequests = new Set<number>();
let activeRequestId: number | null = null;

self.onmessage = async (event: MessageEvent<PlacementWorkerRequest>) => {
  const payload = event.data;

  if (payload.type === 'CANCEL_OPTIMIZATION') {
    if (payload.requestId === activeRequestId) cancelledRequests.add(payload.requestId);
    return;
  }

  if (payload.type !== 'START_OPTIMIZATION') {
    return;
  }

  const { requestId, shape, sizes, settings, options } = payload;

  if (activeRequestId !== null && activeRequestId !== requestId) {
    cancelledRequests.add(activeRequestId);
  }
  activeRequestId = requestId;

  try {
    const result = await runPlacementAsync(shape, sizes, settings, {
      ...options,
      onProgress: (progress) => {
        if (cancelledRequests.has(requestId)) return;
        const msg: PlacementWorkerResponse = {
          type: 'OPTIMIZATION_PROGRESS',
          requestId,
          progress,
        };
        self.postMessage(msg);
      },
      shouldCancel: () => cancelledRequests.has(requestId),
    });

    if (cancelledRequests.has(requestId)) {
      cancelledRequests.delete(requestId);
      const cancelMsg: PlacementWorkerResponse = {
        type: 'OPTIMIZATION_ERROR',
        requestId,
        ok: false,
        error: 'Önceki hesaplama iptal edildi.',
      };
      self.postMessage(cancelMsg);
      return;
    }

    const msg: PlacementWorkerResponse = {
      type: 'OPTIMIZATION_RESULT',
      requestId,
      ok: true,
      result,
    };
    self.postMessage(msg);
  } catch (error) {
    const isCancelled = cancelledRequests.has(requestId);
    cancelledRequests.delete(requestId);
    const msg: PlacementWorkerResponse = {
      type: 'OPTIMIZATION_ERROR',
      requestId,
      ok: false,
      error: isCancelled
        ? 'Önceki hesaplama iptal edildi.'
        : error instanceof Error
          ? error.message
          : 'Yerleşim hesaplanamadı.',
    };
    self.postMessage(msg);
  } finally {
    if (activeRequestId === requestId) {
      activeRequestId = null;
    }
    cancelledRequests.delete(requestId);
  }
};
