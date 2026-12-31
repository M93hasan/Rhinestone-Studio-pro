import type { StoneSizeSpec } from '../types/studio';

export const STONES_PER_GROSS = 144;
const COST_STORAGE_KEY = 'rhinestone-cost-settings-v1';

export type CurrencyCode = 'TRY' | 'USD' | 'EUR';

export interface StoneCostConfig {
  currency: CurrencyCode;
  wastagePercent: number; // Fire % (0-50)
  orderQuantity: number; // Sipariş adedi (>= 1)
  /** Boy ID -> tek taş birim fiyatı */
  unitPrices: Record<string, number>;
}

export const DEFAULT_COST_CONFIG: StoneCostConfig = {
  currency: 'TRY',
  wastagePercent: 5,
  orderQuantity: 1,
  unitPrices: {},
};

export interface StoneCostRow {
  sizeId: string;
  ssCode: string;
  colorHex: string;
  stonesPerUnit: number;
  totalBaseStones: number;
  totalWithWastage: number;
  grossCount: number;
  unitPrice: number;
  grossPrice: number;
  totalCost: number;
}

export interface CostSummary {
  rows: StoneCostRow[];
  totalBaseStones: number;
  totalWithWastage: number;
  totalGross: number;
  grandTotalCost: number;
}

export function unitToGrossPrice(unitPrice: number): number {
  return Number((Math.max(0, unitPrice) * STONES_PER_GROSS).toFixed(2));
}

export function grossToUnitPrice(grossPrice: number): number {
  // Round line totals only. Early rounding compounds across large orders.
  return Math.max(0, grossPrice) / STONES_PER_GROSS;
}

export function calculateCostSummary(
  sizes: StoneSizeSpec[],
  countsBySize: Record<string, number>,
  config: StoneCostConfig,
): CostSummary {
  const wastageFactor = 1 + Math.max(0, Math.min(50, config.wastagePercent)) / 100;
  const qty = Math.max(1, Math.round(config.orderQuantity || 1));

  const rows: StoneCostRow[] = [];
  let totalBaseStones = 0;
  let totalWithWastage = 0;
  let grandTotalCost = 0;

  for (const size of sizes) {
    const stonesPerUnit = countsBySize[size.id] ?? 0;
    if (stonesPerUnit <= 0) continue;
    const base = stonesPerUnit * qty;
    const withWastage = Math.ceil(Number((base * wastageFactor).toFixed(6)));
    const grossCount = Number((withWastage / STONES_PER_GROSS).toFixed(2));
    const unitPrice = Math.max(0, config.unitPrices[size.id] ?? 0);
    const grossPrice = unitToGrossPrice(unitPrice);
    const totalCost = Number((withWastage * unitPrice).toFixed(2));

    rows.push({
      sizeId: size.id,
      ssCode: size.ssCode,
      colorHex: size.colorHex,
      stonesPerUnit,
      totalBaseStones: base,
      totalWithWastage: withWastage,
      grossCount,
      unitPrice,
      grossPrice,
      totalCost,
    });

    totalBaseStones += base;
    totalWithWastage += withWastage;
    grandTotalCost += totalCost;
  }

  return {
    rows,
    totalBaseStones,
    totalWithWastage,
    totalGross: Number((totalWithWastage / STONES_PER_GROSS).toFixed(2)),
    grandTotalCost: Number(grandTotalCost.toFixed(2)),
  };
}

export function loadCostConfig(): StoneCostConfig {
  try {
    const raw = localStorage.getItem(COST_STORAGE_KEY);
    if (!raw) return DEFAULT_COST_CONFIG;
    const parsed = JSON.parse(raw) as Partial<StoneCostConfig>;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_COST_CONFIG;
    const unitPrices: Record<string, number> = {};
    if (parsed.unitPrices && typeof parsed.unitPrices === 'object') {
      for (const [k, v] of Object.entries(parsed.unitPrices)) {
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
          unitPrices[k] = v;
        }
      }
    }
    return {
      currency: parsed.currency === 'USD' || parsed.currency === 'EUR' ? parsed.currency : 'TRY',
      wastagePercent:
        typeof parsed.wastagePercent === 'number' && Number.isFinite(parsed.wastagePercent)
          ? Math.max(0, Math.min(50, parsed.wastagePercent))
          : 5,
      orderQuantity:
        typeof parsed.orderQuantity === 'number' && Number.isFinite(parsed.orderQuantity)
          ? Math.max(1, Math.round(parsed.orderQuantity))
          : 1,
      unitPrices,
    };
  } catch {
    return DEFAULT_COST_CONFIG;
  }
}

export function saveCostConfig(config: StoneCostConfig): void {
  try {
    localStorage.setItem(COST_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // sessizce geç
  }
}
