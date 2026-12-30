const MOCKUP_STORAGE_KEY = 'rhinestone-product-mockup-v1';
const MAX_LOCAL_MOCKUP_BYTES = 2 * 1024 * 1024;

export interface ProductMockupConfig {
  dataUrl: string;
  fileName: string;
  visible: boolean;
  opacity: number; // 0-100
  scalePct: number; // 20-300
  offsetXMm: number;
  offsetYMm: number;
  rotationDeg: number;
}

export const DEFAULT_MOCKUP_CONFIG: Omit<ProductMockupConfig, 'dataUrl' | 'fileName'> = {
  visible: true,
  opacity: 65,
  scalePct: 100,
  offsetXMm: 0,
  offsetYMm: 0,
  rotationDeg: 0,
};

export function loadLocalMockup(): ProductMockupConfig | null {
  try {
    const raw = localStorage.getItem(MOCKUP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ProductMockupConfig>;
    if (
      !parsed ||
      typeof parsed.dataUrl !== 'string' ||
      !parsed.dataUrl.startsWith('data:image/') ||
      typeof parsed.fileName !== 'string'
    ) {
      return null;
    }
    return {
      dataUrl: parsed.dataUrl,
      fileName: parsed.fileName,
      visible: typeof parsed.visible === 'boolean' ? parsed.visible : true,
      opacity: typeof parsed.opacity === 'number' ? Math.max(0, Math.min(100, parsed.opacity)) : 65,
      scalePct: typeof parsed.scalePct === 'number' ? Math.max(20, Math.min(300, parsed.scalePct)) : 100,
      offsetXMm: typeof parsed.offsetXMm === 'number' && Number.isFinite(parsed.offsetXMm) ? parsed.offsetXMm : 0,
      offsetYMm: typeof parsed.offsetYMm === 'number' && Number.isFinite(parsed.offsetYMm) ? parsed.offsetYMm : 0,
      rotationDeg: typeof parsed.rotationDeg === 'number' && Number.isFinite(parsed.rotationDeg) ? parsed.rotationDeg : 0,
    };
  } catch {
    return null;
  }
}

export function saveLocalMockup(config: ProductMockupConfig | null): boolean {
  try {
    if (!config) {
      localStorage.removeItem(MOCKUP_STORAGE_KEY);
      return true;
    }
    const serialized = JSON.stringify(config);
    if (new Blob([serialized]).size > MAX_LOCAL_MOCKUP_BYTES) {
      return false;
    }
    localStorage.setItem(MOCKUP_STORAGE_KEY, serialized);
    return true;
  } catch {
    return false;
  }
}
