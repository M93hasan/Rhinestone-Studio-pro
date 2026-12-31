import { Coins } from 'lucide-react';
import {
  calculateCostSummary,
  grossToUnitPrice,
  unitToGrossPrice,
  type CurrencyCode,
  type StoneCostConfig,
} from '../services/costCalculator';
import type { StoneSizeSpec } from '../types/studio';

interface CostPanelProps {
  sizes: StoneSizeSpec[];
  countsBySize: Record<string, number>;
  config: StoneCostConfig;
  onChangeConfig: (next: StoneCostConfig) => void;
}

const CURRENCY_SYMBOL: Record<CurrencyCode, string> = {
  TRY: '₺',
  USD: '$',
  EUR: '€',
};

export function CostPanel({ sizes, countsBySize, config, onChangeConfig }: CostPanelProps) {
  const summary = calculateCostSummary(sizes, countsBySize, config);
  const symbol = CURRENCY_SYMBOL[config.currency];

  const updatePrice = (sizeId: string, unitPrice: number) => {
    onChangeConfig({
      ...config,
      unitPrices: {
        ...config.unitPrices,
        [sizeId]: Math.max(0, unitPrice),
      },
    });
  };

  return (
    <section aria-labelledby="heading-cost" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="heading-cost"
          className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]"
        >
          <Coins className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Taş Maliyeti ve Tüketim</span>
        </h2>
        <select
          aria-label="Para birimi"
          value={config.currency}
          onChange={(e) => onChangeConfig({ ...config, currency: e.target.value as CurrencyCode })}
          className="rounded-lg border border-[var(--studio-border)] bg-white px-2 py-0.5 text-xs font-semibold text-[var(--studio-ink)]"
        >
          <option value="TRY">TRY (₺)</option>
          <option value="USD">USD ($)</option>
          <option value="EUR">EUR (€)</option>
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-2.5 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="text-[11px] text-[var(--studio-muted)]">Fire Oranı (%)</span>
          <input
            type="number"
            aria-label="Fire oranı (%)"
            min={0}
            max={50}
            step={1}
            value={config.wastagePercent}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                wastagePercent: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
              })
            }
            className="font-mono-num rounded border border-[var(--studio-border)] bg-white px-2 py-1 text-right text-xs"
          />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-[11px] text-[var(--studio-muted)]">Sipariş Adedi</span>
          <input
            type="number"
            aria-label="Sipariş adedi"
            min={1}
            max={100000}
            step={1}
            value={config.orderQuantity}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                orderQuantity: Math.max(1, Math.round(Number(e.target.value) || 1)),
              })
            }
            className="font-mono-num rounded border border-[var(--studio-border)] bg-white px-2 py-1 text-right text-xs"
          />
        </label>
      </div>

      {summary.rows.length === 0 ? (
        <p className="text-xs text-[var(--studio-muted)]">Maliyet hesabı için önce taş yerleşimi oluşturun.</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="border-b border-[var(--studio-border)] text-[var(--studio-muted)]">
                  <th className="py-1 pr-1">Boy</th>
                  <th className="py-1 px-1 text-right">Birim ({symbol})</th>
                  <th className="py-1 px-1 text-right">Gros ({symbol})</th>
                  <th className="py-1 pl-1 text-right">Tutar</th>
                </tr>
              </thead>
              <tbody>
                {summary.rows.map((row) => (
                  <tr key={row.sizeId} className="border-b border-[var(--studio-border)]/50">
                    <td className="py-1.5 pr-1 font-semibold">
                      <div>{row.ssCode}</div>
                      <div className="font-mono-num text-[10px] font-normal text-[var(--studio-muted)]">
                        {row.totalWithWastage} ad · {row.grossCount} gr
                      </div>
                    </td>
                    <td className="py-1.5 px-1 text-right">
                      <input
                        type="number"
                        aria-label={`${row.ssCode} birim fiyat`}
                        min={0}
                        step={0.01}
                        value={row.unitPrice}
                        onChange={(e) => updatePrice(row.sizeId, Number(e.target.value) || 0)}
                        className="font-mono-num w-14 rounded border border-[var(--studio-border)] bg-white px-1 py-0.5 text-right text-[11px]"
                      />
                    </td>
                    <td className="py-1.5 px-1 text-right">
                      <input
                        type="number"
                        aria-label={`${row.ssCode} gros fiyat`}
                        min={0}
                        step={1}
                        value={unitToGrossPrice(row.unitPrice)}
                        onChange={(e) => updatePrice(row.sizeId, grossToUnitPrice(Number(e.target.value) || 0))}
                        className="font-mono-num w-16 rounded border border-[var(--studio-border)] bg-white px-1 py-0.5 text-right text-[11px]"
                      />
                    </td>
                    <td className="font-mono-num py-1.5 pl-1 text-right font-semibold">
                      {symbol}
                      {row.totalCost.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl border border-amber-200 bg-[var(--studio-accent-soft)]/50 p-2.5 text-xs">
            <div>
              <div className="text-[11px] text-[var(--studio-muted)]">Toplam Tüketim</div>
              <div className="font-mono-num font-bold text-[var(--studio-ink)]">
                {summary.totalWithWastage} taş ({summary.totalGross} gros)
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-[var(--studio-muted)]">Toplam Maliyet</div>
              <div className="font-mono-num font-bold text-[var(--studio-accent-strong)]">
                {symbol}
                {summary.grandTotalCost.toFixed(2)}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
