import { useRef } from 'react';
import { CircleDot, FileUp, Layers, Shapes, Sparkles } from 'lucide-react';
import type { LayoutModeId, LayoutModeOption, ShapePreset, StoneSizeSpec } from '../types/studio';
import { LayoutPatternIcon, ShapeThumbnail } from './icons/StudioIcons';

interface LeftSidebarProps {
  shapes: ShapePreset[];
  selectedShapeId: string;
  onSelectShape: (shapeId: string) => void;
  onUploadSvgFile: (file: File) => void;
  svgImportError: string | null;
  svgImportWarning: string | null;
  customShapeWidthMm: number | null;
  onChangeCustomShapeWidth: (widthMm: number) => void;
  stoneCatalog: StoneSizeSpec[];
  selectedSizeIds: string[];
  onToggleSize: (sizeId: string) => void;
  layoutModes: LayoutModeOption[];
  selectedLayoutMode: LayoutModeId;
  onSelectLayoutMode: (mode: LayoutModeId) => void;
}

export function LeftSidebar({
  shapes,
  selectedShapeId,
  onSelectShape,
  onUploadSvgFile,
  svgImportError,
  svgImportWarning,
  customShapeWidthMm,
  onChangeCustomShapeWidth,
  stoneCatalog,
  selectedSizeIds,
  onToggleSize,
  layoutModes,
  selectedLayoutMode,
  onSelectLayoutMode,
}: LeftSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <aside
      aria-label="Şekil, taş boyu ve yerleşim seçimi"
      className="studio-panel studio-panel-scroll flex flex-col gap-5 p-4"
    >
      {/* Şekil seçimi */}
      <section aria-labelledby="heading-shapes">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h2
            id="heading-shapes"
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]"
          >
            <Shapes className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Şekil</span>
          </h2>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".svg,image/svg+xml"
              aria-label="SVG dosyası seç"
              className="visually-hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadSvgFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="studio-transition studio-interactive inline-flex items-center gap-1 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--studio-ink)]"
            >
              <FileUp className="h-3.5 w-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
              <span>SVG Yükle</span>
            </button>
          </div>
        </div>

        {svgImportError && (
          <p
            role="alert"
            className="mb-2.5 rounded-lg border border-red-200 bg-[var(--studio-danger-soft)] px-2.5 py-2 text-xs text-[var(--studio-danger)]"
          >
            {svgImportError}
          </p>
        )}
        {svgImportWarning && (
          <p className="mb-2.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
            {svgImportWarning}
          </p>
        )}

        <div className="grid grid-cols-1 gap-2">
          {shapes.map((shape) => {
            const active = shape.id === selectedShapeId;
            return (
              <button
                key={shape.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectShape(shape.id)}
                className={`studio-transition studio-interactive flex items-center gap-3 rounded-xl border p-2.5 text-left ${
                  active
                    ? 'border-[var(--studio-accent)] bg-[var(--studio-accent-soft)]/55'
                    : 'border-[var(--studio-border)] bg-[var(--studio-surface)]'
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                    active
                      ? 'border-amber-300 bg-white text-[var(--studio-accent-strong)]'
                      : 'border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] text-[var(--studio-muted)]'
                  }`}
                >
                  <ShapeThumbnail shape={shape} className="h-7 w-7" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-[var(--studio-ink)]">
                      {shape.name}
                    </span>
                    <span className="font-mono-num shrink-0 text-[11px] text-[var(--studio-muted)]">
                      {shape.widthMm}×{shape.heightMm} mm
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--studio-muted)]">
                    <span className="shrink-0 rounded bg-[var(--studio-surface-subtle)] px-1.5 py-0.5 font-medium text-[var(--studio-ink)] border border-[var(--studio-border)]">
                      {shape.isOpen ? 'Açık çizgi' : shape.hasHoles ? 'İç boşluklu' : 'Tek parça'}
                    </span>
                    <span className="truncate">{shape.description}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {selectedShapeId === 'custom-svg' && customShapeWidthMm !== null && customShapeWidthMm > 0 && (
          <div className="mt-2.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-2.5">
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="custom-svg-width" className="text-xs font-medium text-[var(--studio-ink)]">
                Yüklenen şekil genişliği (mm)
              </label>
              <span className="font-mono-num text-xs font-semibold text-[var(--studio-accent-strong)]">
                {customShapeWidthMm.toFixed(1)} mm
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="custom-svg-width"
                type="range"
                min={0.01}
                max={Math.max(500, customShapeWidthMm)}
                step={0.01}
                value={customShapeWidthMm}
                onChange={(e) => onChangeCustomShapeWidth(Number(e.target.value))}
                className="w-full"
              />
              <input
                type="number"
                aria-label="Yüklenen şekil genişliği sayısal değer (mm)"
                min={0.01}
                step={0.01}
                value={customShapeWidthMm}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val) && val >= 0.01) {
                    onChangeCustomShapeWidth(val);
                  }
                }}
                className="font-mono-num w-16 rounded-lg border border-[var(--studio-border)] bg-white px-2 py-1 text-right text-xs text-[var(--studio-ink)]"
              />
            </div>
          </div>
        )}
      </section>

      <hr className="border-[var(--studio-border)]" />

      {/* Taş boyları */}
      <section aria-labelledby="heading-stones">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h2
            id="heading-stones"
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]"
          >
            <CircleDot className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Taş Boyları</span>
          </h2>
          <span className="font-mono-num text-[11px] font-medium text-[var(--studio-muted)]">
            {selectedSizeIds.length} seçili
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          {stoneCatalog.map((stone) => {
            const checked = selectedSizeIds.includes(stone.id);
            const checkboxId = `stone-size-${stone.id}`;
            return (
              <label
                key={stone.id}
                htmlFor={checkboxId}
                className={`studio-transition studio-interactive flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 ${
                  checked
                    ? 'border-[var(--studio-accent)] bg-[var(--studio-accent-soft)]/35'
                    : 'border-[var(--studio-border)] bg-[var(--studio-surface)]'
                }`}
              >
                <input
                  id={checkboxId}
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleSize(stone.id)}
                  className="h-4 w-4 shrink-0 rounded"
                />
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                  style={{ backgroundColor: stone.colorHex }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--studio-ink)]">
                      {stone.ssCode}
                    </span>
                    <span className="text-xs text-[var(--studio-muted)]">{stone.label}</span>
                  </div>
                  <div className="font-mono-num mt-0.5 flex items-center gap-2 text-[11px] text-[var(--studio-muted)]">
                    <span>Taş: {stone.stoneDiameter.toFixed(1)} mm</span>
                    <span aria-hidden="true">·</span>
                    <span>Delik: {stone.holeDiameter.toFixed(1)} mm</span>
                  </div>
                </div>
              </label>
            );
          })}
        </div>

        {selectedSizeIds.length === 0 && (
          <p
            role="alert"
            className="mt-2 rounded-lg border border-red-200 bg-[var(--studio-danger-soft)] px-2.5 py-2 text-xs text-[var(--studio-danger)]"
          >
            Önizleme için en az bir taş boyu seçin.
          </p>
        )}
      </section>

      <hr className="border-[var(--studio-border)]" />

      {/* Yerleşim türü */}
      <section aria-labelledby="heading-layouts">
        <h2
          id="heading-layouts"
          className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]"
        >
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Yerleşim Türü</span>
        </h2>

        <div className="flex flex-col gap-2">
          {layoutModes.map((mode) => {
            const active = selectedLayoutMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                aria-pressed={mode.available ? active : undefined}
                aria-disabled={!mode.available}
                onClick={() => {
                  if (mode.available) onSelectLayoutMode(mode.id);
                }}
                className={`studio-transition flex items-start gap-2.5 rounded-xl border p-2.5 text-left ${
                  !mode.available
                    ? 'cursor-not-allowed border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] opacity-65'
                    : active
                      ? 'border-[var(--studio-accent)] bg-[var(--studio-accent-soft)]/50'
                      : 'studio-interactive border-[var(--studio-border)] bg-[var(--studio-surface)]'
                }`}
              >
                <div
                  className={`shrink-0 ${
                    active ? 'text-[var(--studio-accent-strong)]' : 'text-[var(--studio-muted)]'
                  }`}
                >
                  <LayoutPatternIcon mode={mode.id} className="h-9 w-9" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-sm font-semibold text-[var(--studio-ink)]">
                      {mode.name}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                        mode.available
                          ? 'bg-amber-100 text-[var(--studio-accent-strong)]'
                          : 'bg-stone-200/80 text-[var(--studio-muted)]'
                      }`}
                    >
                      {mode.available && <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />}
                      {mode.badgeText}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-snug text-[var(--studio-muted)]">
                    {mode.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
}


