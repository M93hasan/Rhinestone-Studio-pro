import { useState } from 'react';
import { Download, Footprints, Layers } from 'lucide-react';
import { generateShoeGradingBatch, type GradedShoeSizeResult } from '../services/footwearTools';
import type { PlacementSettings, ShapePreset, StoneSizeSpec } from '../types/studio';

interface FootwearPanelProps {
  shape: ShapePreset;
  selectedSizes: StoneSizeSpec[];
  settings: PlacementSettings;
  pairMirrorActive: boolean;
  onTogglePairMirror: () => void;
  onExportBatchItem: (item: GradedShoeSizeResult) => Promise<void>;
}

export function FootwearPanel({
  shape,
  selectedSizes,
  settings,
  pairMirrorActive,
  onTogglePairMirror,
  onExportBatchItem,
}: FootwearPanelProps) {
  const [baseEu, setBaseEu] = useState(37);
  const [minEu, setMinEu] = useState(36);
  const [maxEu, setMaxEu] = useState(40);
  const [includePair, setIncludePair] = useState(true);
  const [batch, setBatch] = useState<GradedShoeSizeResult[]>([]);
  const [busy, setBusy] = useState(false);

  const handleGenerate = () => {
    if (selectedSizes.length === 0 || shape.isOpen) return;
    setBusy(true);
    try {
      const generated = generateShoeGradingBatch({
        shape,
        sizes: selectedSizes,
        settings,
        baseEuSize: baseEu,
        minEuSize: minEu,
        maxEuSize: maxEu,
        includePairMirror: includePair,
      });
      setBatch(generated);
    } finally {
      setBusy(false);
    }
  };

  const handleExportAll = async () => {
    for (const item of batch) {
      if (item.exportable) {
        await onExportBatchItem(item);
      }
    }
  };

  return (
    <section aria-labelledby="heading-footwear" className="flex flex-col gap-3">
      <h2
        id="heading-footwear"
        className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]"
      >
        <Footprints className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Ayakkabıcılık Üretim Araçları</span>
      </h2>

      <button
        type="button"
        aria-pressed={pairMirrorActive}
        onClick={onTogglePairMirror}
        className={`studio-interactive flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold ${
          pairMirrorActive
            ? 'border-[var(--studio-accent)] bg-[var(--studio-accent-soft)]/60 text-[var(--studio-accent-strong)]'
            : 'border-[var(--studio-border)] bg-white text-[var(--studio-ink)]'
        }`}
      >
        <span>Sağ / Sol Çift Ayna Önizleme</span>
        <span>{pairMirrorActive ? 'Açık' : 'Kapalı'}</span>
      </button>

      <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-2.5 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-[var(--studio-ink)]">
          <Layers className="h-3.5 w-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
          <span>Numara Serileme ve Toplu Üretim</span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <label className="flex flex-col gap-0.5 text-[11px] text-[var(--studio-muted)]">
            <span>Baz No</span>
            <input
              type="number"
              aria-label="Baz ayakkabı numarası"
              min={20}
              max={50}
              value={baseEu}
              onChange={(e) => setBaseEu(Number(e.target.value) || 37)}
              className="font-mono-num rounded border border-[var(--studio-border)] bg-white px-1.5 py-1 text-xs text-[var(--studio-ink)]"
            />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] text-[var(--studio-muted)]">
            <span>Min No</span>
            <input
              type="number"
              aria-label="Minimum ayakkabı numarası"
              min={20}
              max={50}
              value={minEu}
              onChange={(e) => setMinEu(Number(e.target.value) || 36)}
              className="font-mono-num rounded border border-[var(--studio-border)] bg-white px-1.5 py-1 text-xs text-[var(--studio-ink)]"
            />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] text-[var(--studio-muted)]">
            <span>Maks No</span>
            <input
              type="number"
              aria-label="Maksimum ayakkabı numarası"
              min={20}
              max={50}
              value={maxEu}
              onChange={(e) => setMaxEu(Number(e.target.value) || 40)}
              className="font-mono-num rounded border border-[var(--studio-border)] bg-white px-1.5 py-1 text-xs text-[var(--studio-ink)]"
            />
          </label>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={includePair}
            onChange={(e) => setIncludePair(e.target.checked)}
          />
          <span>Sağ + Sol çift olarak üret</span>
        </label>

        <button
          type="button"
          disabled={busy || selectedSizes.length === 0 || shape.isOpen}
          onClick={handleGenerate}
          className="rounded-lg bg-[var(--studio-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--studio-accent-strong)] disabled:opacity-50"
        >
          {busy ? 'Serileme Hesaplanıyor...' : 'Serileme Hesapla'}
        </button>
      </div>

      {batch.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="max-h-48 overflow-auto rounded-xl border border-[var(--studio-border)]">
            <table className="w-full border-collapse text-left text-[11px]">
              <thead className="sticky top-0 bg-[var(--studio-surface-subtle)] text-[var(--studio-muted)]">
                <tr className="border-b border-[var(--studio-border)]">
                  <th className="px-2 py-1">No</th>
                  <th className="px-2 py-1">Yön</th>
                  <th className="px-2 py-1 text-right">Taş</th>
                  <th className="px-2 py-1 text-right">DXF</th>
                </tr>
              </thead>
              <tbody>
                {batch.map((item) => (
                  <tr key={`${item.euSize}-${item.side}`} className="border-b border-[var(--studio-border)]/50">
                    <td className="font-mono-num px-2 py-1 font-semibold">{item.euSize}</td>
                    <td className="px-2 py-1">{item.side === 'left' ? 'Sol' : 'Sağ'}</td>
                    <td className="font-mono-num px-2 py-1 text-right">{item.result.totalStones}</td>
                    <td className="px-2 py-1 text-right">
                      <button
                        type="button"
                        disabled={!item.exportable}
                        onClick={() => void onExportBatchItem(item)}
                        aria-label={`${item.euSize} ${item.side === 'left' ? 'Sol' : 'Sağ'} DXF indir`}
                        className="inline-flex items-center gap-0.5 rounded border border-[var(--studio-border)] bg-white px-1.5 py-0.5 text-[10px] font-semibold hover:bg-stone-50 disabled:opacity-40"
                      >
                        <Download className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            onClick={() => void handleExportAll()}
            className="studio-interactive inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--studio-border-strong)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--studio-ink)]"
          >
            <Download className="h-3.5 w-3.5 text-[var(--studio-accent)]" />
            <span>Toplu DXF İndir ({batch.filter((b) => b.exportable).length} dosya)</span>
          </button>
        </div>
      )}
    </section>
  );
}
