import { AlertTriangle, BarChart3, Percent, Ruler, Shuffle } from 'lucide-react';
import { clampRatioValue, getRatioTotal } from '../services/ratioUtils';
import type {
  BorderFillType,
  DoubleLineSide,
  GapBasis,
  GradientDirection,
  LayoutModeId,
  PlacementResult,
  PlacementSettings,
  RadialDirection,
  ShapePreset,
  StoneSizeSpec,
} from '../types/studio';

interface RightInspectorProps {
  shape: ShapePreset;
  settings: PlacementSettings;
  onUpdateSettings: (patch: Partial<PlacementSettings>) => void;
  onRerunWithNewSeed: () => void;
  onChangeRatio?: (sizeId: string, value: number) => void;
  onNormalizeRatios?: () => void;
  selectedSizes: StoneSizeSpec[];
  result: PlacementResult | null;
}

const SINGLE_STONE_MODES: LayoutModeId[] = [
  'line',
  'double-line',
  'contour',
  'grid',
  'honeycomb',
  'diagonal-rows',
  'circular',
  'spiral',
];

const SEEDED_MODES: LayoutModeId[] = [
  'natural-mixed',
  'natural-sparse',
  'free-mix',
  'density-gradient',
  'size-gradient',
  'radial-outward',
];

function singleStoneDescription(mode: LayoutModeId): string {
  switch (mode) {
    case 'line':
      return 'Tek boy kullanılır; taş merkezleri çizgiyi izler. Kenar payı çizgi modunda uygulanmaz.';
    case 'double-line':
      return 'Tek boy kullanılır; çizginin seçilen tarafında veya iki yanında paralel sıralar oluşturur.';
    case 'contour':
      return 'Tek boy kullanılır; dış sınır içinden ve iç boşluk çevresinden kenar payını koruyarak tek sıra dizer.';
    case 'honeycomb':
      return 'Tek boy kullanılır; kaydırmalı altıgen satırlarla sıkı dolgu yapar ve kenar payını korur.';
    case 'diagonal-rows':
      return 'Tek boy kullanılır; seçilen açı ve satır aralığıyla çapraz sıralar oluşturur.';
    case 'circular':
      return 'Tek boy kullanılır; seçilen merkez etrafında eş merkezli ayrı halkalar dizer.';
    case 'spiral':
      return 'Tek boy kullanılır; merkezden dışa kesintisiz spiral hat boyunca taş dizer.';
    default:
      return 'Tek boy kullanılır; eşit satır ve sütunlarla hizalı dolgu yapar ve kenar payını korur.';
  }
}

export function RightInspector({
  shape,
  settings,
  onUpdateSettings,
  onRerunWithNewSeed,
  onChangeRatio,
  onNormalizeRatios,
  selectedSizes,
  result,
}: RightInspectorProps) {
  const basisNoteId = 'gap-basis-safety-note';
  const mode = settings.layoutMode;
  const isLineMode = mode === 'line' || mode === 'double-line';
  const showSingleStoneSelect = SINGLE_STONE_MODES.includes(mode);
  const showSeedControl =
    SEEDED_MODES.includes(mode) ||
    (mode === 'border-fill' && (settings.borderFillType ?? 'natural-mixed') === 'natural-mixed');
  const supportsRatios =
    mode === 'natural-mixed' ||
    mode === 'natural-sparse' ||
    mode === 'free-mix' ||
    (mode === 'border-fill' && (settings.borderFillType ?? 'natural-mixed') === 'natural-mixed');
  const selectedIds = selectedSizes.map((s) => s.id);
  const totalRatio = getRatioTotal(settings.sizeRatios, selectedIds);

  const density = settings.density ?? (mode === 'natural-sparse' ? 55 : 75);
  const gradientDirection = settings.gradientDirection ?? 'right';
  const startDensity = settings.startDensity ?? 100;
  const endDensity = settings.endDensity ?? 20;
  const diagonalAngle = settings.diagonalAngle ?? 45;
  const rowGap = settings.rowGap ?? 1.0;
  const ringGap = settings.ringGap ?? 0.8;
  const centerOffsetX = settings.centerOffsetX ?? 0;
  const centerOffsetY = settings.centerOffsetY ?? 0;
  const radialDirection = settings.radialDirection ?? 'center-dense';
  const lineOffset = settings.doubleLineOffset ?? 1.0;
  const doubleLineSide = settings.doubleLineSide ?? 'both';
  const borderFillType = settings.borderFillType ?? 'natural-mixed';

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
          <span>Ölçü ve Yerleşim Ayarları</span>
        </h2>

        <div className="flex flex-col gap-4">
          {!['natural-sparse', 'free-mix', 'radial-outward'].includes(mode) && <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="input-density" className="text-sm font-medium text-[var(--studio-ink)]">Taş sıklığı / yoğunluğu</label>
              <span className="font-mono-num text-xs font-semibold">%{settings.density ?? 100}</span>
            </div>
            <input id="input-density" type="range" min={10} max={100} step={5} value={settings.density ?? 100} onChange={(e) => onUpdateSettings({ density: Number(e.target.value) })} className="w-full" />
            <p className="mt-1 text-xs text-[var(--studio-muted)]">%100 üretilen tüm taşları kullanır; düşürdükçe taşlar seyrelir. Taş çapları ve en az aralık değişmez.</p>
          </div>}
          {showSingleStoneSelect && (
            <div>
              <label htmlFor="line-stone" className="mb-1 block text-sm font-medium text-[var(--studio-ink)]">
                {mode === 'line' || mode === 'double-line'
                  ? 'Çizgide kullanılacak taş'
                  : 'Yerleşimde kullanılacak taş'}
              </label>
              <select
                id="line-stone"
                className="w-full rounded-lg border border-[var(--studio-border)] bg-white p-2 text-sm text-[var(--studio-ink)]"
                value={
                  selectedSizes.some((s) => s.id === settings.lineSizeId)
                    ? settings.lineSizeId
                    : selectedSizes[0]?.id ?? ''
                }
                onChange={(e) => onUpdateSettings({ lineSizeId: e.target.value })}
              >
                {selectedSizes.length === 0 && <option value="">Önce taş boyu seçin</option>}
                {selectedSizes.map((size) => (
                  <option key={size.id} value={size.id}>
                    {size.ssCode} · {size.stoneDiameter.toFixed(1)} mm
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-[var(--studio-muted)]">{singleStoneDescription(mode)}</p>
            </div>
          )}

          {/* Kenar ve İç Dolgu özel ayarları */}
          {mode === 'border-fill' && (
            <div className="flex flex-col gap-3 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3">
              <div>
                <label htmlFor="border-stone" className="mb-1 block text-xs font-semibold text-[var(--studio-ink)]">
                  Kenar sırası taşı
                </label>
                <select
                  id="border-stone"
                  className="w-full rounded-lg border border-[var(--studio-border)] bg-white p-2 text-xs text-[var(--studio-ink)]"
                  value={
                    selectedSizes.some((s) => s.id === settings.borderSizeId)
                      ? settings.borderSizeId
                      : selectedSizes[0]?.id ?? ''
                  }
                  onChange={(e) => onUpdateSettings({ borderSizeId: e.target.value })}
                >
                  {selectedSizes.length === 0 && <option value="">Önce taş boyu seçin</option>}
                  {selectedSizes.map((size) => (
                    <option key={size.id} value={size.id}>
                      {size.ssCode} · Taş {size.stoneDiameter.toFixed(1)} mm
                    </option>
                  ))}
                </select>
              </div>

              <fieldset>
                <legend className="mb-1.5 text-xs font-semibold text-[var(--studio-ink)]">
                  İç dolgu türü
                </legend>
                <div className="grid grid-cols-1 gap-1.5">
                  {(
                    [
                      { id: 'natural-mixed', label: 'Doğal Karışık (Seçili boylar)' },
                      { id: 'grid', label: 'Düzenli Izgara (Tek boy)' },
                      { id: 'honeycomb', label: 'Bal Peteği (Tek boy)' },
                    ] as { id: BorderFillType; label: string }[]
                  ).map((opt) => (
                    <label
                      key={opt.id}
                      className={`studio-transition flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                        borderFillType === opt.id
                          ? 'border-[var(--studio-accent)] bg-white text-[var(--studio-ink)]'
                          : 'border-[var(--studio-border)] bg-transparent text-[var(--studio-muted)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="borderFillType"
                        value={opt.id}
                        checked={borderFillType === opt.id}
                        onChange={() => onUpdateSettings({ borderFillType: opt.id })}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {borderFillType === 'natural-mixed' ? (
                <p className="text-[11px] leading-snug text-[var(--studio-muted)]">
                  İç dolgu, solda seçili tüm taş boylarını kenar taşlarıyla çakışmadan kullanır.
                </p>
              ) : (
                <div>
                  <label htmlFor="fill-stone" className="mb-1 block text-xs font-semibold text-[var(--studio-ink)]">
                    İç dolgu taşı
                  </label>
                  <select
                    id="fill-stone"
                    className="w-full rounded-lg border border-[var(--studio-border)] bg-white p-2 text-xs text-[var(--studio-ink)]"
                    value={
                      selectedSizes.some((s) => s.id === settings.fillSizeId)
                        ? settings.fillSizeId
                        : selectedSizes[selectedSizes.length - 1]?.id ?? ''
                    }
                    onChange={(e) => onUpdateSettings({ fillSizeId: e.target.value })}
                  >
                    {selectedSizes.length === 0 && <option value="">Önce taş boyu seçin</option>}
                    {selectedSizes.map((size) => (
                      <option key={size.id} value={size.id}>
                        {size.ssCode} · Taş {size.stoneDiameter.toFixed(1)} mm
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Doğal Seyrek, Serbest Karışım ve Merkezden Dışa yoğunluk ayarı */}
          {(mode === 'natural-sparse' || mode === 'free-mix' || mode === 'radial-outward') && (
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label htmlFor="input-density" className="text-sm font-medium text-[var(--studio-ink)]">
                  Yoğunluk
                </label>
                <span className="font-mono-num text-xs font-semibold text-[var(--studio-accent-strong)]">
                  %{density}
                </span>
              </div>
              <input
                id="input-density"
                type="range"
                min={10}
                max={100}
                step={5}
                value={density}
                aria-valuetext={`%${density}`}
                onChange={(e) => onUpdateSettings({ density: Number(e.target.value) })}
                className="w-full"
              />
              <p className="mt-1 text-xs text-[var(--studio-muted)]">
                Seyreklik taş çaplarını küçültmeden taşlar arası mesafe artırılarak sağlanır.
              </p>
            </div>
          )}

          {/* Yoğunluk veya Boy Geçişi yönü */}
          {(mode === 'density-gradient' || mode === 'size-gradient') && (
            <fieldset className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3">
              <legend className="px-1 text-xs font-semibold text-[var(--studio-ink)]">
                Geçiş yönü
              </legend>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'right', label: 'Sağa doğru' },
                    { id: 'left', label: 'Sola doğru' },
                    { id: 'down', label: 'Aşağı doğru' },
                    { id: 'up', label: 'Yukarı doğru' },
                  ] as { id: GradientDirection; label: string }[]
                ).map((dir) => (
                  <label
                    key={dir.id}
                    className={`studio-transition flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                      gradientDirection === dir.id
                        ? 'border-[var(--studio-accent)] bg-white text-[var(--studio-ink)]'
                        : 'border-[var(--studio-border)] bg-transparent text-[var(--studio-muted)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="gradientDirection"
                      value={dir.id}
                      checked={gradientDirection === dir.id}
                      onChange={() => onUpdateSettings({ gradientDirection: dir.id })}
                    />
                    <span>{dir.label}</span>
                  </label>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--studio-muted)]">
                {mode === 'density-gradient'
                  ? 'Başlangıç kenarında sık başlar, seçilen yönde kademeli olarak seyrekleşir.'
                  : 'Başlangıç kenarında büyük taşlar, seçilen yönde küçük taşlar ağırlık kazanır.'}
              </p>
            </fieldset>
          )}

          {/* Başlangıç / Bitiş Yoğunluğu (yalnızca Yoğundan Seyreğe Geçiş) */}
          {mode === 'density-gradient' && (
            <div className="flex flex-col gap-3">
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="input-start-density" className="text-sm font-medium text-[var(--studio-ink)]">
                    Başlangıç yoğunluğu
                  </label>
                  <span className="font-mono-num text-xs font-semibold text-[var(--studio-accent-strong)]">
                    %{startDensity}
                  </span>
                </div>
                <input
                  id="input-start-density"
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={startDensity}
                  aria-valuetext={`%${startDensity}`}
                  onChange={(e) => onUpdateSettings({ startDensity: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="input-end-density" className="text-sm font-medium text-[var(--studio-ink)]">
                    Bitiş yoğunluğu
                  </label>
                  <span className="font-mono-num text-xs font-semibold text-[var(--studio-accent-strong)]">
                    %{endDensity}
                  </span>
                </div>
                <input
                  id="input-end-density"
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={endDensity}
                  aria-valuetext={`%${endDensity}`}
                  onChange={(e) => onUpdateSettings({ endDensity: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
            </div>
          )}

          {/* Çapraz Sıralar ayarları */}
          {mode === 'diagonal-rows' && (
            <div className="flex flex-col gap-3">
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="input-diagonal-angle" className="text-sm font-medium text-[var(--studio-ink)]">
                    Sıra açısı (derece)
                  </label>
                  <span className="font-mono-num text-xs font-semibold text-[var(--studio-accent-strong)]">
                    {diagonalAngle}°
                  </span>
                </div>
                <input
                  id="input-diagonal-angle"
                  type="range"
                  min={-90}
                  max={90}
                  step={5}
                  value={diagonalAngle}
                  aria-valuetext={`${diagonalAngle} derece`}
                  onChange={(e) => onUpdateSettings({ diagonalAngle: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="input-row-gap" className="text-sm font-medium text-[var(--studio-ink)]">
                    Satırlar arası boşluk (mm)
                  </label>
                  <span className="font-mono-num text-xs font-semibold text-[var(--studio-accent-strong)]">
                    {rowGap.toFixed(1)} mm
                  </span>
                </div>
                <input
                  id="input-row-gap"
                  type="range"
                  min={0}
                  max={10}
                  step={0.1}
                  value={rowGap}
                  aria-valuetext={`${rowGap.toFixed(1)} mm`}
                  onChange={(e) => onUpdateSettings({ rowGap: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
            </div>
          )}

          {/* Dairesel ve Spiral sıra aralığı */}
          {(mode === 'circular' || mode === 'spiral') && (
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label htmlFor="input-ring-gap" className="text-sm font-medium text-[var(--studio-ink)]">
                  Sıralar arası boşluk (mm)
                </label>
                <span className="font-mono-num text-xs font-semibold text-[var(--studio-accent-strong)]">
                  {ringGap.toFixed(1)} mm
                </span>
              </div>
              <input
                id="input-ring-gap"
                type="range"
                min={0}
                max={10}
                step={0.1}
                value={ringGap}
                aria-valuetext={`${ringGap.toFixed(1)} mm`}
                onChange={(e) => onUpdateSettings({ ringGap: Number(e.target.value) })}
                className="w-full"
              />
            </div>
          )}

          {/* Merkezden Dışa yön seçimi */}
          {mode === 'radial-outward' && (
            <fieldset className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3">
              <legend className="px-1 text-xs font-semibold text-[var(--studio-ink)]">
                Işınsal yoğunluk yönü
              </legend>
              <div className="mt-1.5 flex flex-col gap-1.5">
                {(
                  [
                    { id: 'center-dense', label: 'Merkez sık → Dışa seyrelir' },
                    { id: 'edge-dense', label: 'Merkez seyrek → Dışa sıklaşır' },
                    { id: 'uniform', label: 'Dengeli ışınsal yayılım' },
                  ] as { id: RadialDirection; label: string }[]
                ).map((opt) => (
                  <label
                    key={opt.id}
                    className={`studio-transition flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                      radialDirection === opt.id
                        ? 'border-[var(--studio-accent)] bg-white text-[var(--studio-ink)]'
                        : 'border-[var(--studio-border)] bg-transparent text-[var(--studio-muted)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="radialDirection"
                      value={opt.id}
                      checked={radialDirection === opt.id}
                      onChange={() => onUpdateSettings({ radialDirection: opt.id })}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--studio-muted)]">
                Halka ve spiralden farklı olarak taşları merkezden ışınsal hatlar boyunca dağıtır.
              </p>
            </fieldset>
          )}

          {/* Merkez noktası kaydırma (Dairesel, Spiral, Merkezden Dışa) */}
          {(mode === 'circular' || mode === 'spiral' || mode === 'radial-outward') && (
            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-2.5">
              <div>
                <div className="mb-1 flex items-center justify-between gap-1">
                  <label htmlFor="input-center-x" className="text-xs font-medium text-[var(--studio-ink)]">
                    Merkez X
                  </label>
                  <span className="font-mono-num text-[11px] font-semibold text-[var(--studio-accent-strong)]">
                    {centerOffsetX > 0 ? `+${centerOffsetX}` : centerOffsetX}%
                  </span>
                </div>
                <input
                  id="input-center-x"
                  type="range"
                  min={-50}
                  max={50}
                  step={5}
                  value={centerOffsetX}
                  onChange={(e) => onUpdateSettings({ centerOffsetX: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between gap-1">
                  <label htmlFor="input-center-y" className="text-xs font-medium text-[var(--studio-ink)]">
                    Merkez Y
                  </label>
                  <span className="font-mono-num text-[11px] font-semibold text-[var(--studio-accent-strong)]">
                    {centerOffsetY > 0 ? `+${centerOffsetY}` : centerOffsetY}%
                  </span>
                </div>
                <input
                  id="input-center-y"
                  type="range"
                  min={-50}
                  max={50}
                  step={5}
                  value={centerOffsetY}
                  onChange={(e) => onUpdateSettings({ centerOffsetY: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
            </div>
          )}

          {/* Çift Çizgi Takibi ayarları */}
          {mode === 'double-line' && (
            <div className="flex flex-col gap-3">
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="input-line-offset" className="text-sm font-medium text-[var(--studio-ink)]">
                    Çizgiden uzaklık (mm)
                  </label>
                  <span className="font-mono-num text-xs font-semibold text-[var(--studio-accent-strong)]">
                    {lineOffset.toFixed(1)} mm
                  </span>
                </div>
                <input
                  id="input-line-offset"
                  type="range"
                  min={0}
                  max={10}
                  step={0.1}
                  value={lineOffset}
                  aria-valuetext={`${lineOffset.toFixed(1)} mm`}
                  onChange={(e) => onUpdateSettings({ doubleLineOffset: Number(e.target.value) })}
                  className="w-full"
                />
              </div>

              <fieldset className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3">
                <legend className="px-1 text-xs font-semibold text-[var(--studio-ink)]">
                  Çizgi tarafı
                </legend>
                <div className="mt-1.5 flex flex-col gap-1.5">
                  {(
                    [
                      { id: 'both', label: 'İki taraf (Paralel çift sıra)' },
                      { id: 'left', label: 'Tek taraf (Sol / İç sıra)' },
                      { id: 'right', label: 'Tek taraf (Sağ / Dış sıra)' },
                    ] as { id: DoubleLineSide; label: string }[]
                  ).map((opt) => (
                    <label
                      key={opt.id}
                      className={`studio-transition flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                        doubleLineSide === opt.id
                          ? 'border-[var(--studio-accent)] bg-white text-[var(--studio-ink)]'
                          : 'border-[var(--studio-border)] bg-transparent text-[var(--studio-muted)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="doubleLineSide"
                        value={opt.id}
                        checked={doubleLineSide === opt.id}
                        onChange={() => onUpdateSettings({ doubleLineSide: opt.id })}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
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
          {!isLineMode && <div>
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

          {/* Örnekleme adımı (Doğal Sık) ve varyasyon tohumu */}
          {showSeedControl && (
            <div className={`grid gap-2.5 ${mode === 'natural-mixed' ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {mode === 'natural-mixed' && (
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
              )}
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

          {/* Manuel Taş Dağılımı (%) */}
          {supportsRatios && selectedSizes.length >= 1 && (
            <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--studio-ink)]">
                  <Percent className="h-3.5 w-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                  <span>Taş Dağılım Oranları</span>
                </span>
                <span
                  data-testid="ratio-total-badge"
                  className={`font-mono-num rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                    totalRatio === 100
                      ? 'bg-emerald-100 text-emerald-800'
                      : totalRatio === 0
                        ? 'bg-red-100 text-red-800'
                        : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  Toplam: %{totalRatio}
                </span>
              </div>

              <div className="flex flex-col gap-2.5">
                {selectedSizes.map((size) => {
                  const val = clampRatioValue(settings.sizeRatios?.[size.id] ?? 0);
                  const sliderId = `ratio-slider-${size.id}`;
                  const numberId = `ratio-input-${size.id}`;
                  return (
                    <div key={size.id} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={sliderId}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--studio-ink)]"
                        >
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-full border border-black/15"
                            style={{ backgroundColor: size.colorHex }}
                          />
                          <span>{size.ssCode}</span>
                          <span className="font-mono-num text-[11px] font-normal text-[var(--studio-muted)]">
                            ({size.stoneDiameter.toFixed(1)} mm)
                          </span>
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            id={numberId}
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            aria-label={`${size.ssCode} oranı sayısal (%)`}
                            value={val}
                            onChange={(e) => {
                              const parsed = Number(e.target.value);
                              if (Number.isFinite(parsed)) {
                                onChangeRatio?.(size.id, clampRatioValue(parsed));
                              }
                            }}
                            className="font-mono-num w-14 rounded-md border border-[var(--studio-border)] bg-white px-1.5 py-0.5 text-right text-xs text-[var(--studio-ink)]"
                          />
                          <span className="text-[11px] font-medium text-[var(--studio-muted)]">%</span>
                        </div>
                      </div>
                      <input
                        id={sliderId}
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        aria-label={`${size.ssCode} oranı (%)`}
                        aria-valuetext={`%${val}`}
                        value={val}
                        onChange={(e) => {
                          onChangeRatio?.(size.id, clampRatioValue(Number(e.target.value)));
                        }}
                        className="w-full cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={onNormalizeRatios}
                  className="studio-transition studio-interactive w-full rounded-lg border border-[var(--studio-border)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--studio-ink)]"
                >
                  %100&apos;e orantılı tamamla
                </button>
              </div>

              {result?.ratioNotice && (
                <p
                  role="status"
                  className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] leading-snug text-amber-900"
                >
                  {result.ratioNotice}
                </p>
              )}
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
          {result.boundary && (
            <p className="text-xs text-[var(--studio-ink)]">
              Kenar ihlali: <strong>{result.boundary.stoneViolations}</strong> taş,{' '}
              <strong>{result.boundary.holeViolations}</strong> delik
            </p>
          )}
          <p className="mt-2 text-[11px] text-[var(--studio-muted)]">
            {result.boundary
              ? 'Makine toleransları bu kontrolde değerlendirilmez.'
              : 'Çizgi modunda kenar kontrolü uygulanmaz; makine toleransları değerlendirilmez.'}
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
          <caption className="visually-hidden">Boya göre taş adet ve oran dağılımı</caption>
          <thead>
            <tr className="border-b border-[var(--studio-border)] text-[11px] font-semibold text-[var(--studio-muted)]">
              <th scope="col" className="py-1.5 pr-1.5">
                Boy
              </th>
              <th scope="col" className="py-1.5 px-1.5">
                Taş / Delik
              </th>
              <th scope="col" className="py-1.5 px-1.5 text-right">
                Adet
              </th>
              <th scope="col" className="py-1.5 pl-1.5 text-right">
                Oran
              </th>
            </tr>
          </thead>
          <tbody>
            {selectedSizes.map((size) => {
              const count = result?.countsBySize[size.id] ?? 0;
              const actualPct = result?.actualRatios?.[size.id];
              const targetPct = result?.targetRatios?.[size.id];
              return (
                <tr key={size.id} className="border-b border-[var(--studio-border)]/60 last:border-b-0">
                  <td className="py-2 pr-1.5 font-semibold text-[var(--studio-ink)]">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: size.colorHex }}
                      />
                      {size.ssCode}
                    </span>
                  </td>
                  <td className="font-mono-num py-2 px-1.5 text-[11px] text-[var(--studio-muted)]">
                    {size.stoneDiameter.toFixed(1)} / {size.holeDiameter.toFixed(1)} mm
                  </td>
                  <td className="font-mono-num py-2 px-1.5 text-right font-semibold text-[var(--studio-ink)]">
                    {count}
                  </td>
                  <td className="font-mono-num py-2 pl-1.5 text-right">
                    <div className="font-semibold text-[var(--studio-ink)]">
                      {actualPct !== undefined ? `%${actualPct.toFixed(1)}` : '—'}
                    </div>
                    {targetPct !== undefined && (
                      <div className="text-[10px] text-[var(--studio-muted)]">
                        Hedef %{targetPct.toFixed(0)}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </aside>
  );
}



