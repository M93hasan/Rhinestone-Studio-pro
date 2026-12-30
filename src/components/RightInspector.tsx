import { ProductionPanel, type GradeExport } from './ProductionPanel';
import { MAX_CUT_EXPORT_STONES } from '../services/exportLimits';
import {measure} from '../services/forms';
import { ContourChoice } from './ContourChoice';
import { MockupPanel } from './MockupPanel';
import { FootwearPanel } from './FootwearPanel';
import type { ProductMockupConfig } from '../services/productMockup';
import type { GradedShoeSizeResult } from '../services/footwearTools';
import { BarChart3, CheckCircle2, Gauge, History, Percent, Redo2, Ruler, Shuffle, Square, Undo2 } from 'lucide-react';
import {
  computeMaxRatioDeviation,
  isRatioWithinTolerance,
} from '../services/placementMetrics';
import { clampRatioValue, getRatioTotal } from '../services/ratioUtils';
import type {
  BorderFillType,
  DoubleLineSide,
  GradientDirection,
  LayoutModeId,
  OptimizationLevel,
  OptimizationProgress,
  PlacementResult,
  PlacementSettings,
  RadialDirection,
  RatioMode,
  ShapePreset,
  StoneSizeSpec,
} from '../types/studio';

interface RightInspectorProps {
  exportGrade?: GradeExport;
  shape: ShapePreset;
  settings: PlacementSettings;
  onUpdateSettings: (patch: Partial<PlacementSettings>) => void;
  onRerunWithNewSeed: () => void;
  onChangeRatio?: (sizeId: string, value: number) => void;
  onNormalizeRatios?: () => void;
  canUndoSettings?: boolean;
  canRedoSettings?: boolean;
  onUndoSettings?: () => void;
  onRedoSettings?: () => void;
  selectedSizes: StoneSizeSpec[];
  catalog: StoneSizeSpec[];
  summarySizes?: StoneSizeSpec[];
  result: PlacementResult | null;
  isOptimizing?: boolean;
  optimizationProgress?: OptimizationProgress | null;
  stoppedWithBest?: boolean;
  onStopOptimization?: () => void;
  onUseBestProgressResult?: () => void;
  previousResult?: PlacementResult | null;
  optimizedResult?: PlacementResult | null;
  comparisonView?: 'previous' | 'optimized';
  onSelectComparisonView?: (view: 'previous' | 'optimized') => void;
  onRevertToPrevious?: () => void;
  onCommitOptimizedResult?: () => void;
  mockup?: ProductMockupConfig | null;
  onChangeMockup?: (next: ProductMockupConfig | null) => void;
  pairMirrorActive?: boolean;
  onTogglePairMirror?: () => void;
  onExportBatchItem?: (item: GradedShoeSizeResult) => Promise<boolean>;
}

const OPTIMIZATION_LEVELS: Array<{
  id: OptimizationLevel;
  label: string;
  description: string;
}> = [
  { id: 'quick', label: 'Hızlı', description: 'Hızlı önizleme ve temel yerleşim.' },
  { id: 'balanced', label: 'Dengeli', description: 'Hız ve doluluk dengesi.' },
  { id: 'dense', label: 'Sık', description: 'Gelişmiş boşluk doldurma.' },
  { id: 'maximum', label: 'Maksimum', description: 'Taşları yeniden konumlandırarak yüksek doluluk.' },
  { id: 'ultra', label: 'Ultra', description: 'Daha uzun süreli gelişmiş optimizasyon.' },
];

const RATIO_MODES: Array<{
  id: RatioMode;
  label: string;
  description: string;
}> = [
  {
    id: 'strict',
    label: 'Kesin oran',
    description: 'Tam sayı yuvarlamasının izin verdiği en yakın taş dağılımını hedefler.',
  },
  {
    id: 'balanced',
    label: 'Dengeli',
    description: 'En fazla ±2 yüzde puanı sapma.',
  },
  {
    id: 'density',
    label: 'Doluluk öncelikli',
    description: 'En fazla ±5 yüzde puanı sapma.',
  },
  {
    id: 'free-fill',
    label: 'Serbest boşluk doldurma',
    description: 'Uygun boşluklara küçük taş eklenmesine izin verir.',
  },
];

function fmtTr(value: number, decimals = 2): string {
  return value.toFixed(decimals).replace('.', ',');
}

function fmtGapMm(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${fmtTr(value, 2)} mm`;
}

const SINGLE_STONE_MODES: LayoutModeId[] = [
  'line',
  'double-line',
  'multi-line',
  'wave-rows',
  'zigzag-rows',
  'contour',
  'grid',
  'honeycomb',
  'diagonal-rows',
  'circular',
  'spiral',
];

const SEEDED_MODES: LayoutModeId[] = [
  'free-mix',
  'density-gradient',
  'size-gradient',
  'radial-outward',
];

function singleStoneDescription(mode: LayoutModeId): string {
  switch (mode) {
    case 'wave-rows':
    case 'zigzag-rows':
      return 'Tek boy kullanılır; dalga yüksekliği ve uzunluğu ayarlanabilir.';
    case 'multi-line':
      return 'Tek boy kullanılır; çizginin seçilen yanında ayarlanabilir sayıda paralel sıra oluşturur.';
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
  exportGrade,
  shape,
  settings,
  onUpdateSettings,
  onRerunWithNewSeed,
  onChangeRatio,
  onNormalizeRatios,
  canUndoSettings = false,
  canRedoSettings = false,
  onUndoSettings,
  onRedoSettings,
  selectedSizes, catalog,
  summarySizes = selectedSizes,
  result,
  isOptimizing = false,
  optimizationProgress = null,
  stoppedWithBest = false,
  onStopOptimization,
  onUseBestProgressResult,
  previousResult = null,
  optimizedResult = null,
  comparisonView = 'optimized',
  onSelectComparisonView,
  onRevertToPrevious,
  onCommitOptimizedResult,
  mockup,
  onChangeMockup,
  pairMirrorActive = false,
  onTogglePairMirror,
  onExportBatchItem,
}: RightInspectorProps) {
  const mode = settings.layoutMode;
  const isLineMode = mode === 'line' || mode === 'double-line' || mode === 'multi-line';
  const showSingleStoneSelect = SINGLE_STONE_MODES.includes(mode);
  const showSeedControl =
    SEEDED_MODES.includes(mode) ||
    (mode === 'border-fill' && (settings.borderFillType ?? 'natural-mixed') === 'natural-mixed') ||
    (mode === 'regional' &&
      ((settings.regionFirst ?? 'grid') === 'natural-mixed' ||
        (settings.regionSecond ?? 'natural-mixed') === 'natural-mixed' || settings.regionThird==='natural-mixed'));
  const supportsRatios =
    mode === 'free-mix' ||
    (mode === 'border-fill' && (settings.borderFillType ?? 'natural-mixed') === 'natural-mixed');
  const selectedIds = selectedSizes.map((s) => s.id);
  const totalRatio = getRatioTotal(settings.sizeRatios, selectedIds);
  const optimizationLevel: OptimizationLevel = settings.optimizationLevel ?? 'dense';
  const ratioMode: RatioMode = settings.ratioMode ?? 'balanced';
  const activeLevelInfo = OPTIMIZATION_LEVELS.find((l) => l.id === optimizationLevel) ?? OPTIMIZATION_LEVELS[2];
  const activeRatioModeInfo = RATIO_MODES.find((r) => r.id === ratioMode) ?? RATIO_MODES[1];
  const hasZeroRatioStone = selectedSizes.some((s) => clampRatioValue(settings.sizeRatios?.[s.id] ?? 0) === 0);

  const density = settings.density ?? 75;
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

  const metrics = result?.metrics;
  const contourCount=result?.stones.filter(s=>s.contour).length ?? 0;
  const progressGain = optimizationProgress
    ? optimizationProgress.bestStoneCount - optimizationProgress.initialStoneCount
    : 0;

  return (
    <aside
      aria-label="Ölçü ayarları ve taş özeti"
      className="studio-panel studio-panel-scroll flex flex-col gap-5 p-4"
    >
      {/* Canlı optimizasyon ilerleme göstergesi */}
      {(isOptimizing || stoppedWithBest) && (
        <section
          aria-labelledby="heading-progress"
          className="rounded-xl border border-amber-300 bg-[var(--studio-accent-soft)]/55 p-3"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 id="heading-progress" className="text-xs font-semibold text-[var(--studio-accent-strong)]">
              {isOptimizing ? 'Maksimum doluluk hesaplanıyor' : 'Optimizasyon durduruldu'}
            </h2>
            {optimizationProgress && (
              <span className="font-mono-num text-xs font-bold text-[var(--studio-accent-strong)]">
                %{Math.round(optimizationProgress.progressPercent)}
              </span>
            )}
          </div>

          <progress
            className="studio-progress mb-2.5 h-2 w-full"
            max={100}
            value={optimizationProgress ? Math.round(optimizationProgress.progressPercent) : undefined}
            aria-label="Maksimum doluluk hesaplama ilerlemesi"
          />

          {optimizationProgress ? (
            <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-[var(--studio-ink)]">
              <div className="flex justify-between gap-1">
                <dt className="text-[var(--studio-muted)]">Deneme:</dt>
                <dd className="font-mono-num font-semibold">
                  {optimizationProgress.currentVariant}/{optimizationProgress.totalVariants}
                </dd>
              </div>
              <div className="flex justify-between gap-1">
                <dt className="text-[var(--studio-muted)]">Başlangıç:</dt>
                <dd className="font-mono-num font-semibold">{optimizationProgress.initialStoneCount} taş</dd>
              </div>
              <div className="flex justify-between gap-1">
                <dt className="text-[var(--studio-muted)]">En iyi sonuç:</dt>
                <dd className="font-mono-num font-semibold">{optimizationProgress.bestStoneCount} taş</dd>
              </div>
              <div className="flex justify-between gap-1">
                <dt className="text-[var(--studio-muted)]">Kazanılan:</dt>
                <dd className="font-mono-num font-semibold text-emerald-700">
                  {progressGain >= 0 ? `+${progressGain}` : progressGain} taş
                </dd>
              </div>
              <div className="col-span-2 flex justify-between gap-1">
                <dt className="text-[var(--studio-muted)]">Geçen süre:</dt>
                <dd className="font-mono-num font-semibold">
                  {fmtTr(optimizationProgress.elapsedMs / 1000, 1)} saniye
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-[11px] text-[var(--studio-muted)]">
              Başlangıç: {previousResult?.totalStones ?? result?.totalStones ?? 0} taş · Varyasyonlar hazırlanıyor…
            </p>
          )}

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {isOptimizing && onStopOptimization && (
              <button
                type="button"
                onClick={onStopOptimization}
                className="studio-transition inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-xs font-semibold text-[var(--studio-danger)] hover:bg-red-50"
              >
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                <span>Durdur</span>
              </button>
            )}
            {onUseBestProgressResult && (optimizationProgress?.bestStoneCount ?? 0) > 0 && (
              <button
                type="button"
                onClick={onUseBestProgressResult}
                className="studio-transition inline-flex items-center gap-1 rounded-lg bg-[var(--studio-accent)] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[var(--studio-accent-strong)]"
              >
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>En iyi sonucu kullan</span>
              </button>
            )}
            {onRevertToPrevious && previousResult && (
              <button
                type="button"
                onClick={onRevertToPrevious}
                className="studio-transition inline-flex items-center gap-1 rounded-lg border border-[var(--studio-border-strong)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--studio-ink)] hover:bg-[var(--studio-surface-subtle)]"
              >
                <History className="h-3 w-3" aria-hidden="true" />
                <span>Önceki yerleşime dön</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Önce ve sonra karşılaştırma / geri alma */}
      {!isOptimizing && previousResult && optimizedResult && (
        <section
          aria-labelledby="heading-comparison"
          className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2
              id="heading-comparison"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]"
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Yerleşim Karşılaştırması</span>
            </h2>
          </div>

          <div className="mb-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              aria-pressed={comparisonView === 'previous'}
              onClick={() => onSelectComparisonView?.('previous')}
              className={`studio-transition rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                comparisonView === 'previous'
                  ? 'border-[var(--studio-accent)] bg-white text-[var(--studio-ink)]'
                  : 'border-[var(--studio-border)] bg-transparent text-[var(--studio-muted)]'
              }`}
            >
              Önceki Yerleşim
            </button>
            <button
              type="button"
              aria-pressed={comparisonView === 'optimized'}
              onClick={() => onSelectComparisonView?.('optimized')}
              className={`studio-transition rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                comparisonView === 'optimized'
                  ? 'border-[var(--studio-accent)] bg-white text-[var(--studio-ink)]'
                  : 'border-[var(--studio-border)] bg-transparent text-[var(--studio-muted)]'
              }`}
            >
              Optimize Edilmiş Yerleşim
            </button>
          </div>

          {(() => {
            const prevCov = previousResult.metrics?.stoneCoveragePercent ?? 0;
            const optCov = optimizedResult.metrics?.stoneCoveragePercent ?? 0;
            const prevGap =
              settings.gapBasis === 'stone'
                ? previousResult.metrics?.minimumStoneGap
                : previousResult.metrics?.minimumHoleGap;
            const optGap =
              settings.gapBasis === 'stone'
                ? optimizedResult.metrics?.minimumStoneGap
                : optimizedResult.metrics?.minimumHoleGap;
            const prevDev = computeMaxRatioDeviation(
              previousResult.targetRatios,
              previousResult.actualRatios,
              selectedIds,
            );
            const optDev = computeMaxRatioDeviation(
              optimizedResult.targetRatios,
              optimizedResult.actualRatios,
              selectedIds,
            );
            const added = optimizedResult.totalStones - previousResult.totalStones;
            return (
              <dl className="grid grid-cols-1 gap-1 text-[11px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--studio-muted)]">Toplam taş</dt>
                  <dd className="font-mono-num font-semibold text-[var(--studio-ink)]">
                    {previousResult.totalStones} → {optimizedResult.totalStones}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--studio-muted)]">Gerçek doluluk</dt>
                  <dd className="font-mono-num font-semibold text-[var(--studio-ink)]">
                    %{fmtTr(prevCov)} → %{fmtTr(optCov)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--studio-muted)]">Minimum aralık</dt>
                  <dd className="font-mono-num font-semibold text-[var(--studio-ink)]">
                    {fmtGapMm(prevGap)} → {fmtGapMm(optGap)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--studio-muted)]">Oran sapması</dt>
                  <dd className="font-mono-num font-semibold text-[var(--studio-ink)]">
                    %{fmtTr(prevDev)} → %{fmtTr(optDev)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--studio-muted)]">Eklenen taş</dt>
                  <dd className={`font-mono-num font-semibold ${added >= 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                    {added >= 0 ? `+${added}` : added}
                  </dd>
                </div>
              </dl>
            );
          })()}

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={onRevertToPrevious}
              className="studio-transition flex-1 rounded-lg border border-[var(--studio-border-strong)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--studio-ink)] hover:bg-[var(--studio-surface)]"
            >
              Geri Al
            </button>
            <button
              type="button"
              onClick={onCommitOptimizedResult}
              className="studio-transition flex-1 rounded-lg bg-[var(--studio-accent)] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[var(--studio-accent-strong)]"
            >
              Optimize Edilmiş Sonucu Kullan
            </button>
          </div>
        </section>
      )}

      {/* Ölçü ve aralık ayarları */}
      <section aria-labelledby="heading-settings">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2
            id="heading-settings"
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]"
          >
            <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ölçü ve Yerleşim Ayarları</span>
          </h2>
          {(onUndoSettings || onRedoSettings) && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!canUndoSettings}
                onClick={onUndoSettings}
                aria-label="Ayarları geri al"
                title="Ayarları geri al"
                className="rounded-md border border-[var(--studio-border)] bg-white p-1 text-[var(--studio-ink)] hover:bg-[var(--studio-surface-subtle)] disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={!canRedoSettings}
                onClick={onRedoSettings}
                aria-label="Ayarları yinele"
                title="Ayarları yinele"
                className="rounded-md border border-[var(--studio-border)] bg-white p-1 text-[var(--studio-ink)] hover:bg-[var(--studio-surface-subtle)] disabled:opacity-40"
              >
                <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4">
          {!shape.isOpen && mode!=='contour' && mode!=='border-fill' &&
            <ContourChoice catalog={catalog} value={settings.contourSizeId}
              onChange={contourSizeId=>onUpdateSettings({contourSizeId})}/>}
          {mode === 'free-mix' && (
            <fieldset className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3">
              <legend className="px-1 text-xs font-semibold text-[var(--studio-ink)]">
                Yerleşim Kalitesi
              </legend>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {OPTIMIZATION_LEVELS.map((opt) => {
                  const selected = optimizationLevel === opt.id;
                  return (
                    <label
                      key={opt.id}
                      className={`studio-transition flex cursor-pointer items-center justify-center rounded-lg border px-2 py-1 text-center text-xs font-medium ${
                        selected
                          ? 'border-[var(--studio-accent)] bg-white text-[var(--studio-ink)] ring-1 ring-[var(--studio-accent)]/30'
                          : 'border-[var(--studio-border)] bg-transparent text-[var(--studio-muted)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="optimizationLevel"
                        value={opt.id}
                        checked={selected}
                        onChange={() => onUpdateSettings({ optimizationLevel: opt.id })}
                        className="visually-hidden"
                      />
                      <span>{opt.label}</span>
                    </label>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] font-medium text-[var(--studio-ink)]">
                {activeLevelInfo.description}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-[var(--studio-muted)]">
                Hesaplama süresi tasarıma ve cihazın performansına göre değişebilir.
              </p>
            </fieldset>
          )}

          {mode !== 'radial-outward' && <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="input-density" className="text-sm font-medium text-[var(--studio-ink)]">Taş sıklığı / yoğunluğu</label>
              <span className="font-mono-num text-xs font-semibold">%{settings.density ?? 100}</span>
            </div>
            <input id="input-density" type="range" min={10} max={100} step={5} value={settings.density ?? 100} onChange={(e) => onUpdateSettings({ density: Number(e.target.value) })} className="w-full" />
            <p className="mt-1 text-xs text-[var(--studio-muted)]">%100 hedef sıklık ayarıdır; düşürdükçe taşlar seyrelir. Gerçek alan doluluğu Yerleşim Analizi bölümünde gösterilir.</p>
          </div>}
          {showSingleStoneSelect && (
            <div>
              <label htmlFor="line-stone" className="mb-1 block text-sm font-medium text-[var(--studio-ink)]">
                {mode === 'line' || mode === 'double-line' || mode === 'multi-line'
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
                    {size.ssCode} · {measure(size)}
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
                    settings.contourSizeId ?? (selectedSizes.some((s) => s.id === settings.borderSizeId)
                      ? settings.borderSizeId
                      : selectedSizes[0]?.id ?? '')
                  }
                  onChange={(e) => onUpdateSettings({ borderSizeId: e.target.value, contourSizeId:e.target.value })}
                >
                  {selectedSizes.length === 0 && <option value="">Önce taş boyu seçin</option>}
                  {catalog.map((size) => (
                    <option key={size.id} value={size.id}>
                      {size.ssCode} · Taş {measure(size)}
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
                        {size.ssCode} · Taş {measure(size)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Merkezden Dışa yoğunluk ayarı */}
          {mode === 'radial-outward' && (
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
                      (mode !== 'density-gradient' || !settings.gradientAxis) && gradientDirection === dir.id
                        ? 'border-[var(--studio-accent)] bg-white text-[var(--studio-ink)]'
                        : 'border-[var(--studio-border)] bg-transparent text-[var(--studio-muted)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="gradientDirection"
                      value={dir.id}
                      checked={(mode !== 'density-gradient' || !settings.gradientAxis) && gradientDirection === dir.id}
                      onChange={() => onUpdateSettings({ gradientDirection: dir.id, ...(mode==='density-gradient' ? {gradientAxis:undefined} : {}) })}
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
                  min={0}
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
                  min={0}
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

          {/* Dairesel, Spiral ve Kademeli Halka sıra aralığı */}
          {(mode === 'circular' || mode === 'spiral' || mode === 'stepped-rings') && (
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

          {/* Çift / Çok Sıralı Çizgi Takibi ayarları */}
          {(mode === 'double-line' || mode === 'multi-line') && (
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

              {mode === 'multi-line' && (
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="input-multi-line-rows" className="text-sm font-medium text-[var(--studio-ink)]">
                    Her taraftaki sıra sayısı
                  </label>
                  <input
                    id="input-multi-line-rows"
                    aria-label="Her taraftaki sıra sayısı"
                    type="number"
                    min={1}
                    max={5}
                    step={1}
                    value={settings.multiLineRows ?? 2}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) {
                        onUpdateSettings({ multiLineRows: Math.round(Math.max(1, Math.min(5, val))) });
                      }
                    }}
                    className="font-mono-num w-16 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] px-2 py-1 text-right text-xs text-[var(--studio-ink)]"
                  />
                </div>
              )}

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

          {/* Dalga ve Zikzak ayarları */}
          {(mode === 'wave-rows' || mode === 'zigzag-rows') && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="input-wave-amplitude" className="text-xs font-medium text-[var(--studio-ink)]">
                  Dalga yüksekliği (mm)
                </label>
                <input
                  id="input-wave-amplitude"
                  aria-label="Dalga yüksekliği (mm)"
                  type="number"
                  min={0}
                  max={20}
                  step={0.5}
                  value={settings.waveAmplitude ?? 2}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val)) {
                      onUpdateSettings({ waveAmplitude: Math.max(0, Math.min(20, val)) });
                    }
                  }}
                  className="font-mono-num w-20 rounded-lg border border-[var(--studio-border)] bg-white px-2 py-1 text-right text-xs text-[var(--studio-ink)]"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="input-wave-length" className="text-xs font-medium text-[var(--studio-ink)]">
                  Dalga uzunluğu (mm)
                </label>
                <input
                  id="input-wave-length"
                  aria-label="Dalga uzunluğu (mm)"
                  type="number"
                  min={2}
                  max={100}
                  step={1}
                  value={settings.waveLength ?? 16}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val)) {
                      onUpdateSettings({ waveLength: Math.max(2, Math.min(100, val)) });
                    }
                  }}
                  className="font-mono-num w-20 rounded-lg border border-[var(--studio-border)] bg-white px-2 py-1 text-right text-xs text-[var(--studio-ink)]"
                />
              </div>
            </div>
          )}

          {mode === 'mosaic' && (
            <p className="text-xs text-[var(--studio-muted)]">
              Seçili taşlar sırayla kullanılır. Aynı çapta farklı renkler için katalogdan farklı renkli taşlar ekleyin.
            </p>
          )}

          {/* Bölgesel Dizim ayarları */}
          {mode === 'regional' && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="select-region-axis" className="text-xs font-medium text-[var(--studio-ink)]">
                  Bölme yönü
                </label>
                <select
                  id="select-region-axis"
                  aria-label="Bölme yönü"
                  value={settings.regionAxis ?? 'vertical'}
                  onChange={(e) => onUpdateSettings({ regionAxis: e.target.value as 'vertical' | 'horizontal' })}
                  className="rounded-lg border border-[var(--studio-border)] bg-white px-2 py-1 text-xs text-[var(--studio-ink)]"
                >
                  <option value="vertical">Sol / sağ</option>
                  <option value="horizontal">Üst / alt</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="input-region-split" className="text-xs font-medium text-[var(--studio-ink)]">
                  Bölme noktası (%)
                </label>
                <input
                  id="input-region-split"
                  aria-label="Bölme noktası (%)"
                  type="number"
                  min={10}
                  max={90}
                  value={settings.regionSplit ?? 50}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val)) {
                      onUpdateSettings({ regionSplit: Math.max(10, Math.min(90, val)) });
                    }
                  }}
                  className="font-mono-num w-16 rounded-lg border border-[var(--studio-border)] bg-white px-2 py-1 text-right text-xs text-[var(--studio-ink)]"
                />
              </div>
              {(['regionFirst', 'regionSecond'] as const).map((key, index) => (
                <div key={key} className="flex items-center justify-between gap-2">
                  <label htmlFor={`select-${key}`} className="text-xs font-medium text-[var(--studio-ink)]">
                    {index === 0 ? 'İlk bölge' : 'İkinci bölge'}
                  </label>
                  <select
                    id={`select-${key}`}
                    aria-label={index === 0 ? 'İlk bölge' : 'İkinci bölge'}
                    value={settings[key] ?? (index === 0 ? 'grid' : 'natural-mixed')}
                    onChange={(e) => onUpdateSettings({ [key]: e.target.value as BorderFillType })}
                    className="rounded-lg border border-[var(--studio-border)] bg-white px-2 py-1 text-xs text-[var(--studio-ink)]"
                  >
                    <option value="natural-mixed">Doğal karışık</option>
                    <option value="grid">Izgara</option>
                    <option value="honeycomb">Bal peteği</option>
                  </select>
                </div>
              ))}
              <p className="text-[11px] text-[var(--studio-muted)]">
                Bölge sınırında taşlar arası mesafe korunur.
              </p>
              <label className="text-xs">Üçüncü bölge
                <select value={settings.regionThird ?? ''} className="ml-2 rounded border p-1"
                  onChange={e=>onUpdateSettings({regionThird:(e.target.value || undefined) as BorderFillType | undefined})}>
                  <option value="">Kapalı</option>
                  <option value="natural-mixed">Doğal karışık</option>
                  <option value="grid">Izgara</option>
                  <option value="honeycomb">Bal peteği</option>
                </select>
              </label>
              <p className="text-xs">
                {settings.regionThird && 'İlk bölgeden kalan alan iki eşit parçaya ayrılır.'}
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
            <p className="mt-1 text-xs text-[var(--studio-muted)]">Şekil sınırı ile taşın kenarı arasındaki en az mesafe.</p>
          </div>}

          <p className="text-xs text-[var(--studio-muted)]">
            Yerleşim ve lazer kesimi aynı taş ölçüsünü kullanır. Ölçüyü soldaki kalem simgesinden değiştirebilirsin.
          </p>

          {/* Örnekleme adımı (Doğal Sık) ve varyasyon tohumu */}
          {showSeedControl && (
            <div className={`grid gap-2.5 ${mode === 'free-mix' ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {mode === 'free-mix' && (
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
          {mode==='free-mix' && <div className="space-y-2 text-xs">
            <label><input type="checkbox" checked={!!settings.sizeCounts}
              onChange={e=>onUpdateSettings({sizeCounts:e.target.checked
                ? Object.fromEntries(selectedIds.map(id=>[id,0])) : undefined})} /> Kesin dolgu adedi</label>
            {settings.sizeCounts && <>
              <p>Adetler oran ve yoğunluğun yerini alır. Kontur ayrıca hesaplanır.</p>
              {selectedSizes.map(size=><label key={size.id} className="flex justify-between">{size.ssCode} adet
                <input type="number" min={0} max={20000} step={1} className="w-20 rounded border p-1"
                  value={settings.sizeCounts?.[size.id] ?? 0}
                  onChange={e=>onUpdateSettings({sizeCounts:{...settings.sizeCounts,
                    [size.id]:Math.max(0,Math.min(20000,Math.floor(Number(e.target.value))))}})}/>
              </label>)}
            </>}
          </div>}
          {supportsRatios && !(mode==='free-mix' && settings.sizeCounts) && selectedSizes.length >= 1 && (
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
                            ({measure(size)})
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

              <fieldset className="mt-3 border-t border-[var(--studio-border)] pt-2.5">
                <legend className="text-xs font-semibold text-[var(--studio-ink)]">
                  Oran Hassasiyeti
                </legend>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {RATIO_MODES.map((opt) => {
                    const selected = ratioMode === opt.id;
                    return (
                      <label
                        key={opt.id}
                        className={`studio-transition flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium ${
                          selected
                            ? 'border-[var(--studio-accent)] bg-white text-[var(--studio-ink)] ring-1 ring-[var(--studio-accent)]/25'
                            : 'border-[var(--studio-border)] bg-transparent text-[var(--studio-muted)]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="ratioMode"
                          value={opt.id}
                          checked={selected}
                          onChange={() => onUpdateSettings({ ratioMode: opt.id })}
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[11px] leading-snug text-[var(--studio-muted)]">
                  {activeRatioModeInfo.description}
                </p>
                {hasZeroRatioStone && (
                  <p className="mt-1 text-[11px] leading-snug text-[var(--studio-muted)]">
                    %0 yapılan taşlar yerleşimde kullanılmaz.
                  </p>
                )}
              </fieldset>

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
            Taş aralığı kontrolü
          </h2>
          <p className="mb-2 text-xs text-[var(--studio-muted)]">
            Taşlar arasında {result.clearance.stone.requiredGap.toFixed(1)} mm aralık kontrol edildi.
          </p>
          <p className="text-xs text-[var(--studio-ink)]">
            Taş aralığı ihlali: <strong>{result.clearance.stone.violations}</strong> çift
          </p>

          {result.boundary && (
            <p className="text-xs text-[var(--studio-ink)]">
              Kenar ihlali: <strong>{result.boundary.stoneViolations}</strong> taş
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

      {/* Gerçek Doluluk ve Yerleşim Analizi */}
      <section aria-labelledby="heading-analysis">
        <h2
          id="heading-analysis"
          className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]"
        >
          <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Yerleşim Analizi</span>
        </h2>

        {metrics ? (
          <dl className="grid grid-cols-1 gap-1.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--studio-muted)]">Toplam taş</dt>
              <dd className="font-mono-num font-semibold text-[var(--studio-ink)]">{metrics.totalStones}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--studio-muted)]">Alan doluluğu</dt>
              <dd className="font-mono-num font-semibold text-[var(--studio-ink)]">
                %{fmtTr(metrics.stoneCoveragePercent)}
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--studio-muted)]">Boş alan yüzdesi</dt>
              <dd className="font-mono-num font-semibold text-[var(--studio-ink)]">
                %{fmtTr(metrics.emptySpacePercent)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--studio-muted)]">Minimum taş aralığı</dt>
              <dd className="font-mono-num font-semibold text-[var(--studio-ink)]">
                {fmtGapMm(metrics.minimumStoneGap)}
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--studio-muted)]">Çakışma</dt>
              <dd
                className={`font-mono-num font-semibold ${
                  metrics.collisionCount === 0 ? 'text-emerald-700' : 'text-[var(--studio-danger)]'
                }`}
              >
                {metrics.collisionCount}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--studio-muted)]">Sınır ihlali</dt>
              <dd
                className={`font-mono-num font-semibold ${
                  metrics.boundaryViolationCount === 0 ? 'text-emerald-700' : 'text-[var(--studio-danger)]'
                }`}
              >
                {metrics.boundaryViolationCount}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--studio-muted)]">Optimizasyon süresi</dt>
              <dd className="font-mono-num font-semibold text-[var(--studio-ink)]">
                {metrics.elapsedMs >= 1000 ? `${fmtTr(metrics.elapsedMs / 1000, 1)} sn` : `${Math.round(metrics.elapsedMs)} ms`}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--studio-muted)]">Eklenen taş</dt>
              <dd
                className={`font-mono-num font-semibold ${
                  metrics.addedStones > 0 ? 'text-emerald-700' : 'text-[var(--studio-ink)]'
                }`}
              >
                {metrics.addedStones > 0 ? `+${metrics.addedStones}` : metrics.addedStones}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--studio-muted)]">Tamamlanan varyasyon</dt>
              <dd className="font-mono-num font-semibold text-[var(--studio-ink)]">
                {metrics.completedVariants}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-xs text-[var(--studio-muted)]">Analiz için yerleşim sonucu bekleniyor.</p>
        )}
      </section>

      <hr className="border-[var(--studio-border)]" />

      {!!result?.stones.length && <ProductionPanel key={shape.id+shape.name+shape.widthMm}
        sizes={summarySizes} stones={result.stones} width={shape.widthMm} exportGrade={exportGrade}/>}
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
              {result ? `${Math.round(result.elapsedMs)} ms` : '—'}
            </div>
          </div>
        </div>

        {result && result.totalStones > MAX_CUT_EXPORT_STONES && (
          <p role="status" className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
            Dışa aktarma kapasitesi: Tek DXF veya SVG dosyası en fazla {MAX_CUT_EXPORT_STONES.toLocaleString('tr-TR')} taş destekler. Taş sayısını azaltın veya tasarımı bölgelere ayırın.
          </p>
        )}

        {contourCount>0 && result && <p className="my-2 text-xs text-stone-600">
          Kontur {contourCount} taş · Diğer {result.totalStones-contourCount} taş. Oranlar tüm taşları kapsar.
        </p>}
        <table className="w-full border-collapse text-left text-xs">
          <caption className="visually-hidden">Boya göre taş adet ve oran dağılımı</caption>
          <thead>
            <tr className="border-b border-[var(--studio-border)] text-[11px] font-semibold text-[var(--studio-muted)]">
              <th scope="col" className="py-1.5 pr-1.5">
                Boy
              </th>
              <th scope="col" className="py-1.5 px-1.5">
                Ölçü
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
            {summarySizes.map((size) => {
              const count = result?.countsBySize[size.id] ?? 0;
              const actualPct = result?.actualRatios?.[size.id];
              const targetPct = contourCount ? undefined : result?.targetRatios?.[size.id];
              const withinTolerance =
                targetPct !== undefined && actualPct !== undefined
                  ? isRatioWithinTolerance(targetPct, actualPct, result?.ratioMode ?? ratioMode, result?.totalStones ?? 0)
                  : true;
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
                    {measure(size)}
                  </td>
                  <td className="font-mono-num py-2 px-1.5 text-right font-semibold text-[var(--studio-ink)]">
                    {count}
                  </td>
                  <td className="font-mono-num py-2 pl-1.5 text-right">
                    <div
                      className={`inline-block rounded px-1 py-0.5 text-[11px] font-semibold ${
                        targetPct === undefined
                          ? 'text-[var(--studio-ink)]'
                          : withinTolerance
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {actualPct !== undefined ? `Gerçekleşen: %${fmtTr(actualPct)}` : '—'}
                    </div>
                    {targetPct !== undefined && (
                      <div className="text-[10px] text-[var(--studio-muted)]">
                        Hedef: %{targetPct.toFixed(0)}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {onChangeMockup && (
        <>
          <hr className="border-[var(--studio-border)]" />
          <MockupPanel mockup={mockup ?? null} onChangeMockup={onChangeMockup} />
        </>
      )}

      {onTogglePairMirror && onExportBatchItem && (
        <>
          <hr className="border-[var(--studio-border)]" />
          <FootwearPanel
            source={result}
            shape={shape}
            selectedSizes={summarySizes}
            settings={settings}
            pairMirrorActive={pairMirrorActive}
            onTogglePairMirror={onTogglePairMirror}
            onExportBatchItem={onExportBatchItem}
          />
        </>
      )}
    </aside>
  );
}




