import { AlertTriangle, BarChart3, Ruler, Shuffle } from 'lucide-react';
import type {
  GapBasis,
  PlacementResult,
  PlacementSettings,
  ShapePreset,
  StoneSizeSpec,
} from '../types/studio';

interface RightInspectorProps {
  shape: ShapePreset;
  settings: PlacementSettings;
  onUpdateSettings: (patch: Partial<PlacementSettings>) => void;
  onRerunWithNewSeed: () => void;
  selectedSizes: StoneSizeSpec[];
  result: PlacementResult | null;
}

export function RightInspector({
  shape,
  settings,
  onUpdateSettings,
  onRerunWithNewSeed,
  selectedSizes,
  result,
}: RightInspectorProps) {
  const basisNoteId = 'gap-basis-safety-note';

  return (
    <aside
      aria-label="Ölçü ayarları ve taş özeti"
      className="studio-panel studio-panel-scroll flex flex-col gap-5 p-4"
    >
      {/* Ölçü ve aralık ayarları */}
      <section aria-labelledby="heading-settings">
        <h2
          id="heading-settings"
          className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]"
        >
          <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ölçü ve Aralık Ayarları</span>
        </h2>

        <div className="flex flex-col gap-4">
          {<div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="input-density" className="text-sm font-medium text-[var(--studio-ink)]">Taş sıklığı / yoğunluğu</label>
              <span className="font-mono-num text-xs font-semibold">%{settings.density ?? 100}</span>
            </div>
            <input id="input-density" type="range" min={10} max={100} step={5} value={settings.density ?? 100} onChange={(e) => onUpdateSettings({ density: Number(e.target.value) })} className="w-full" />
            <p className="mt-1 text-xs text-[var(--studio-muted)]">%100 üretilen tüm taşları kullanır; düşürdükçe taşlar seyrelir. Taş çapları ve en az aralık değişmez.</p>
          </div>}
          {(settings.layoutMode === 'line' ||
            settings.layoutMode === 'contour' ||
            settings.layoutMode === 'grid' ||
            settings.layoutMode === 'honeycomb') && (
            <div>
              <label htmlFor="line-stone" className="mb-1 block text-sm font-medium text-[var(--studio-ink)]">
                {settings.layoutMode === 'line'
                  ? 'Çizgide kullanılacak taş'
                  : 'Yerleşimde kullanılacak taş'}
              </label>
              <select id="line-stone" className="w-full rounded-lg border border-[var(--studio-border)] p-2 text-sm"
                value={selectedSizes.some(s => s.id === settings.lineSizeId) ? settings.lineSizeId : selectedSizes[0]?.id ?? ''}
                onChange={e => onUpdateSettings({lineSizeId:e.target.value})}>
                {selectedSizes.length === 0 && <option value="">Önce taş boyu seçin</option>}
                {selectedSizes.map(size => <option key={size.id} value={size.id}>{size.ssCode} · {size.stoneDiameter.toFixed(1)} mm</option>)}
              </select>
              <p className="mt-1 text-xs text-[var(--studio-muted)]">
                {settings.layoutMode === 'line'
                  ? 'Tek boy kullanılır; taş merkezleri çizgiyi izler. Kenar payı çizgi modunda uygulanmaz.'
                  : settings.layoutMode === 'contour'
                    ? 'Tek boy kullanılır; dış sınır içinden ve iç boşluk çevresinden kenar payını koruyarak tek sıra dizer.'
                    : settings.layoutMode === 'honeycomb'
                      ? 'Tek boy kullanılır; kaydırmalı altıgen satırlarla sıkı dolgu yapar ve kenar payını korur.'
                      : 'Tek boy kullanılır; eşit satır ve sütunlarla hizalı dolgu yapar ve kenar payını korur.'}
              </p>
            </div>
          )}
          {/* Taşlar arası boşluk */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="input-gap" className="text-sm font-medium text-[var(--studio-ink)]">
                Taş aralığı (mm)
              </label>
              <span className="font-mono-num text-xs font-semibold text-[var(--studio-accent-strong)]">
                {settings.gap.toFixed(1)} mm
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <input
                id="input-gap"
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={settings.gap}
                onChange={(e) => onUpdateSettings({ gap: Number(e.target.value) })}
                className="w-full"
              />
              <input
                type="number"
                aria-label="Taşlar arası boşluk sayısal değer (mm)"
                min={0}
                max={10}
                step={0.1}
                value={settings.gap}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val) && val >= 0) {
                    onUpdateSettings({ gap: Math.min(10, val) });
                  }
                }}
                className="font-mono-num w-16 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] px-2 py-1 text-right text-xs text-[var(--studio-ink)]"
              />
            </div>
          </div>

          {/* Çizgi boyunca yerleşimde çizgiden normal uzaklık */}
          {settings.layoutMode === 'line' && <div>
            <label htmlFor="input-line-offset" className="text-sm font-medium text-[var(--studio-ink)]">Çizgi ofseti (mm)</label>
            <input id="input-line-offset" type="number" min={-15} max={15} step={0.1} value={settings.lineOffset ?? 0} onChange={(e) => { const value = Number(e.target.value); if (Number.isFinite(value)) onUpdateSettings({ lineOffset: Math.max(-15, Math.min(15, value)) }); }} className="ml-2 w-20 rounded-lg border border-[var(--studio-border)] px-2 py-1 text-sm" />
            <p className="mt-1 text-xs text-[var(--studio-muted)]">0 çizginin üzerinde; artı ve eksi değer çizginin yönüne göre karşı taraflara taşır. Köşelerde yön değişir.</p>
          </div>}
          {/* Kenar payı */}
          {settings.layoutMode !== 'line' && <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="input-edge-gap" className="text-sm font-medium text-[var(--studio-ink)]">
                Kenar ofseti (mm)
              </label>
              <span className="font-mono-num text-xs font-semibold text-[var(--studio-accent-strong)]">
                {settings.edgeGap.toFixed(1)} mm
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <input
                id="input-edge-gap"
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={settings.edgeGap}
                onChange={(e) => onUpdateSettings({ edgeGap: Number(e.target.value) })}
                className="w-full"
              />
              <input
                type="number"
                aria-label="Kenar payı sayısal değer (mm)"
                min={0}
                max={15}
                step={0.1}
                value={settings.edgeGap}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val) && val >= 0) {
                    onUpdateSettings({ edgeGap: Math.min(15, val) });
                  }
                }}
                className="font-mono-num w-16 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] px-2 py-1 text-right text-xs text-[var(--studio-ink)]"
              />
            </div>
            <p className="mt-1 text-xs text-[var(--studio-muted)]">Şekil sınırı ile taşın veya deliğin kenarı arasındaki en az mesafe.</p>
          </div>}

          {/* Mesafe esası seçimi */}
          <fieldset className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3">
            <legend className="px-1 text-xs font-semibold text-[var(--studio-ink)]">
              Mesafe esası (Geçici seçim)
            </legend>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'stone', label: 'Taş çapı' },
                  { id: 'hole', label: 'Delik çapı' },
                ] as { id: GapBasis; label: string }[]
              ).map((basis) => (
                <label
                  key={basis.id}
                  className={`studio-transition flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    settings.gapBasis === basis.id
                      ? 'border-[var(--studio-accent)] bg-white text-[var(--studio-ink)]'
                      : 'border-[var(--studio-border)] bg-transparent text-[var(--studio-muted)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="gapBasis"
                    value={basis.id}
                    checked={settings.gapBasis === basis.id}
                    aria-describedby={basisNoteId}
                    onChange={() => onUpdateSettings({ gapBasis: basis.id })}
                  />
                  <span>{basis.label}</span>
                </label>
              ))}
            </div>
            <p
              id={basisNoteId}
              className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-[var(--studio-muted)]"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--studio-accent)]" aria-hidden="true" />
              <span>
                {result?.warningMessage ??
                  'Seçilen esas, diğer çap için çakışma güvencesi sağlamaz; nihai varsayılan beklenmektedir.'}
              </span>
            </p>
          </fieldset>

          {/* Örnekleme adımı ve varyasyon tohumu */}
          {settings.layoutMode === 'natural-mixed' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="input-step" className="mb-1 block text-xs font-medium text-[var(--studio-muted)]">
                  Izgara adımı (mm)
                </label>
                <input
                  id="input-step"
                  type="number"
                  min={0.5}
                  max={4}
                  step={0.25}
                  value={settings.step}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val) && val >= 0.5) {
                      onUpdateSettings({ step: Math.min(4, val) });
                    }
                  }}
                  className="font-mono-num w-full rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--studio-ink)]"
                />
              </div>
              <div>
                <label htmlFor="input-seed" className="mb-1 block text-xs font-medium text-[var(--studio-muted)]">
                  Varyasyon tohumu
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="input-seed"
                    type="number"
                    min={1}
                    step={1}
                    value={settings.seed}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val >= 1) {
                        onUpdateSettings({ seed: Math.round(val) });
                      }
                    }}
                    className="font-mono-num w-full rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--studio-ink)]"
                  />
                  <button
                    type="button"
                    onClick={onRerunWithNewSeed}
                    aria-label="Yeni yerleşim varyasyonu üret"
                    title="Yeni varyasyon"
                    className="studio-transition studio-interactive inline-flex shrink-0 items-center justify-center rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-1.5 text-[var(--studio-ink)]"
                  >
                    <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      <hr className="border-[var(--studio-border)]" />

      {result?.clearance && (
        <section aria-labelledby="heading-clearance">
          <h2 id="heading-clearance" className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]">
            Taş ve Delik Aralığı
          </h2>
          <p className="mb-2 text-xs text-[var(--studio-muted)]">
            Her iki çap için {result.clearance.stone.requiredGap.toFixed(1)} mm aralık kontrol edildi.
          </p>
          <p className="text-xs text-[var(--studio-ink)]">
            Taş aralığı ihlali: <strong>{result.clearance.stone.violations}</strong> çift
          </p>
          <p className="text-xs text-[var(--studio-ink)]">
            Delik aralığı ihlali: <strong>{result.clearance.hole.violations}</strong> çift
          </p>
          {result.boundary && <p className="text-xs text-[var(--studio-ink)]">
            Kenar ihlali: <strong>{result.boundary.stoneViolations}</strong> taş, <strong>{result.boundary.holeViolations}</strong> delik
          </p>}
          <p className="mt-2 text-[11px] text-[var(--studio-muted)]">
            {result.boundary ? 'Makine toleransları bu kontrolde değerlendirilmez.' : 'Çizgi modunda kenar kontrolü uygulanmaz; makine toleransları değerlendirilmez.'}
          </p>
        </section>
      )}

      <hr className="border-[var(--studio-border)]" />

      {/* Yerleşim özeti */}
      <section aria-labelledby="heading-summary">
        <h2
          id="heading-summary"
          className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]"
        >
          <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Taş Özeti</span>
        </h2>

        <div className="mb-3 grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-2.5">
            <div className="text-[11px] text-[var(--studio-muted)]">Toplam taş</div>
            <div className="font-mono-num mt-0.5 text-lg font-bold text-[var(--studio-ink)]">
              {result?.totalStones ?? 0}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-2.5">
            <div className="text-[11px] text-[var(--studio-muted)]">Şekil / Süre</div>
            <div className="font-mono-num mt-0.5 text-xs font-semibold text-[var(--studio-ink)]">
              {shape.widthMm}×{shape.heightMm} mm
            </div>
            <div className="font-mono-num text-[11px] text-[var(--studio-muted)]">
              {result ? `${result.elapsedMs} ms` : '—'}
            </div>
          </div>
        </div>

        <table className="w-full border-collapse text-left text-xs">
          <caption className="visually-hidden">Boya göre taş adet dağılımı</caption>
          <thead>
            <tr className="border-b border-[var(--studio-border)] text-[11px] font-semibold text-[var(--studio-muted)]">
              <th scope="col" className="py-1.5 pr-2">
                Boy
              </th>
              <th scope="col" className="py-1.5 px-2">
                Taş / Delik
              </th>
              <th scope="col" className="py-1.5 pl-2 text-right">
                Adet
              </th>
            </tr>
          </thead>
          <tbody>
            {selectedSizes.map((size) => (
              <tr key={size.id} className="border-b border-[var(--studio-border)]/60 last:border-b-0">
                <td className="py-2 pr-2 font-semibold text-[var(--studio-ink)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: size.colorHex }}
                    />
                    {size.ssCode}
                  </span>
                </td>
                <td className="font-mono-num py-2 px-2 text-[var(--studio-muted)]">
                  {size.stoneDiameter.toFixed(1)} / {size.holeDiameter.toFixed(1)} mm
                </td>
                <td className="font-mono-num py-2 pl-2 text-right font-semibold text-[var(--studio-ink)]">
                  {result?.countsBySize[size.id] ?? 0}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </aside>
  );
}



