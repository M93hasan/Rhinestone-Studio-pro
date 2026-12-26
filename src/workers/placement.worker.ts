import { calculatePlacement } from '../services/realPlacement';
import type { PlacementWorkerRequest, PlacementWorkerResponse } from '../types/studio';

self.onmessage = (event: MessageEvent<PlacementWorkerRequest>) => {
  const { requestId, shape, sizes, settings } = event.data;
  let response: PlacementWorkerResponse;
  try {
    response = { requestId, ok: true, result: calculatePlacement(shape, sizes, settings) };
  } catch (error) {
    response = { requestId, ok: false, error: error instanceof Error ? error.message : 'Yerleşim hesaplanamadı.' };
  }
  self.postMessage(response);
};
