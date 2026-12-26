import { generateMockPreview } from '../services/mockPreviewGenerator';
import type { PlacementWorkerRequest, PlacementWorkerResponse } from '../types/studio';

self.onmessage = (event: MessageEvent<PlacementWorkerRequest>) => {
  const { requestId, shape, sizes, settings } = event.data;
  try {
    const result = generateMockPreview(shape, sizes, settings);
    const response: PlacementWorkerResponse = {
      requestId,
      ok: true,
      result,
    };
    self.postMessage(response);
  } catch (error) {
    const response: PlacementWorkerResponse = {
      requestId,
      ok: false,
      error: error instanceof Error ? error.message : 'Önizleme hesaplanırken beklenmeyen bir hata oluştu.',
    };
    self.postMessage(response);
  }
};
