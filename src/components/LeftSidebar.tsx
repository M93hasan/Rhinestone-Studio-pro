import {FormTabs} from './FormTabs';
import { LayerRegionPanel } from './LayerRegionPanel';
import type { StudioRegionLayer } from '../services/layersAndRegions';
import type {Form} from '../../engine/stone-profile.mjs';
import {measure} from '../services/forms';
import { useState, useRef } from 'react';
import { Pencil, CircleDot, FileUp, Layers, Search, Shapes, Sparkles } from 'lucide-react';
import type { LayoutModeId, LayoutModeOption, ShapePreset, StoneSizeSpec } from '../types/studio';
import { LayoutPatternIcon, ShapeThumbnail } from './icons/StudioIcons';
import { StoneCatalogEditor } from './StoneCatalogEditor';

interface LeftSidebarProps {
  onSaveProject: () => void;
  onOpenProject: (file: File, settingsOnly?: boolean) => void;
  projectSaveEnabled: boolean;
  shapes: ShapePreset[];
  selectedShapeId: string;
  onSelectShape: (shapeId: string) => void;
  onUploadSvgFile: (file: File) => void;
  svgImportError: string | null;
  svgImportWarning: string | null;
  customShape?: ShapePreset | null;
  customShapeWidthMm: number | null;
  onChangeCustomShapeWidth: (widthMm: number) => void;
  dxfUnitScale?: number;
  onChangeDxfUnitScale?: (scaleMm: number) => void;
  dxfSelectedLayers?: string[];
  onToggleDxfLayer?: (layer: string) => void;
  stoneCatalog: StoneSizeSpec[];
  onSaveStone: (stone: StoneSizeSpec) => boolean | void;
  selectedSizeIds: string[];
  onToggleSize: (sizeId: string) => void;
  layoutModes: LayoutModeOption[];
  selectedLayoutMode: LayoutModeId;
  onSelectLayoutMode: (mode: LayoutModeId) => void;
  regions?: StudioRegionLayer[];
  onChangeRegions?: (next: StudioRegionLayer[]) => void;
}

export function LeftSidebar({
  onSaveProject,
  onOpenProject,
  projectSaveEnabled,
  shapes,
  selectedShapeId,
  onSelectShape,
  onUploadSvgFile,
  svgImportError,
  svgImportWarning,
  customShape,
  customShapeWidthMm,
  onChangeCustomShapeWidth,
  dxfUnitScale = 1,
  onChangeDxfUnitScale,
  dxfSelectedLayers,
  onToggleDxfLayer,
  stoneCatalog,
  onSaveStone,
  selectedSizeIds,
  onToggleSize,
  layoutModes,
  selectedLayoutMode,
  onSelectLayoutMode,
  regions = [],
  onChangeRegions,
}: LeftSidebarProps) {
  const [form,setForm]=useState<Form>('round');
  const [stoneQuery, setStoneQuery] = useState('');
  const [stoneFilter, setStoneFilter] = useState<'all' | 'selected'>('all');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editor = useRef<{ edit: (id: string) => void }>(null);
  const templateRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);

  const detailCount = customShape?.detailContours?.length ?? 0;
  const openPathCount = (customShape?.openPaths?.length ?? 0) + (customShape?.isOpen ? 1 : 0);
  const auxMarkCount = customShape?.auxMarks?.length ?? 0;

  return (
    <aside
      aria-label="Şekil, taş boyu ve yerleşim seçimi"
      className="studio-panel studio-panel-scroll flex flex-col gap-5 p-4"
    >
      <nav aria-label="Düzenleme bölümleri" className="sticky -top-4 z-10 -mx-1 -mb-2 flex gap-1 bg-white py-2 text-xs font-semibold">
        {([['heading-shapes','Şekil'],['heading-stones','Taşlar'],['heading-layouts','Yerleşim']] as const).map(([id,label])=>
          <button key={id} className="flex-1 rounded-lg border border-stone-200 bg-stone-50 hover:bg-amber-50"
            onClick={()=>document.getElementById(id)?.scrollIntoView({block:'start'})}>{label}</button>)}
      </nav>
      <section aria-label="Proje dosyası">
        <div className="flex gap-2">
          <button type="button" disabled={!projectSaveEnabled} onClick={onSaveProject} className="studio-interactive rounded-lg border border-[var(--studio-border)] px-3 py-2 text-xs font-semibold disabled:opacity-50">Projeyi kaydet</button>
          <button type="button" onClick={() => projectInputRef.current?.click()} className="studio-interactive rounded-lg border border-[var(--studio-border)] px-3 py-2 text-xs font-semibold">Proje aç</button>
          <input ref={projectInputRef} type="file" accept=".rhinestone,application/json" aria-label="Proje dosyası seç" className="visually-hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) onOpenProject(file); e.target.value = ''; }} />
        </div>
        <button type="button" onClick={()=>templateRef.current?.click()} className="studio-interactive mt-2 w-full rounded-lg border border-[var(--studio-border)] px-3 py-2 text-xs font-semibold">Projeden ayarları al</button>
        <input ref={templateRef} type="file" accept=".rhinestone" aria-label="Ayarları alınacak proje" className="visually-hidden"
          onChange={e=>{const file=e.target.files?.[0]; if(file) onOpenProject(file,true); e.target.value='';}}/>
        <p className="mt-1 text-xs text-[var(--studio-muted)]">Yeni numaranın şeklini açıp kayıtlı projenin ayarlarını uygulayabilirsin.</p>
      </section>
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
              accept=".svg,.dxf,image/svg+xml,application/dxf,image/vnd.dxf"
              aria-label="SVG veya DXF dosyası seç"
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
              <span>SVG / DXF Yükle</span>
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
                      {shape.sourceFormat === 'dxf'
                        ? shape.isOpen
                          ? 'DXF Çizgi'
                          : 'DXF'
                        : shape.isOpen
                          ? 'Açık çizgi'
                          : shape.hasHoles
                            ? 'İç boşluklu'
                            : 'Tek parça'}
                    </span>
                    <span className="truncate">{shape.description}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {selectedShapeId === 'custom-svg' && customShapeWidthMm !== null && (
          <div className="mt-2.5 flex flex-col gap-2.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-2.5">
            {customShapeWidthMm > 0 && (
              <div>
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

            {(detailCount > 0 || openPathCount > 0 || auxMarkCount > 0) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--studio-muted)]">
                {detailCount > 0 && (
                  <span className="rounded-md border border-teal-200 bg-teal-50 px-1.5 py-0.5 font-medium text-teal-800">
                    {detailCount} detay kontur
                  </span>
                )}
                {openPathCount > 0 && (
                  <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-medium text-amber-900">
                    {openPathCount} açık çizgi
                  </span>
                )}
                {auxMarkCount > 0 && (
                  <span className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-medium text-slate-700">
                    {auxMarkCount} CAD işaret
                  </span>
                )}
              </div>
            )}

            {customShape?.sourceFormat === 'dxf' && customShape.unitlessDxf && onChangeDxfUnitScale && (
              <div>
                <label htmlFor="dxf-unit-scale" className="mb-1 block text-xs font-medium text-[var(--studio-ink)]">
                  Birim ölçeği (birimsiz DXF)
                </label>
                <select
                  id="dxf-unit-scale"
                  value={dxfUnitScale}
                  onChange={(e) => onChangeDxfUnitScale(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--studio-border)] bg-white px-2 py-1 text-xs text-[var(--studio-ink)]"
                >
                  <option value={1}>1 çizim birimi = 1 mm</option>
                  <option value={10}>1 çizim birimi = 10 mm (cm)</option>
                  <option value={25.4}>1 çizim birimi = 25.4 mm (inç)</option>
                </select>
              </div>
            )}

            {customShape?.sourceFormat === 'dxf' &&
              customShape.layers &&
              customShape.layers.length > 1 &&
              onToggleDxfLayer && (
                <div>
                  <span className="mb-1 block text-xs font-medium text-[var(--studio-ink)]">
                    DXF Katmanları ({customShape.layers.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {customShape.layers.map((layer) => {
                      const active = !dxfSelectedLayers?.length || dxfSelectedLayers.includes(layer);
                      return (
                        <button
                          key={layer}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onToggleDxfLayer(layer)}
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                            active
                              ? 'border-[var(--studio-accent)] bg-white text-[var(--studio-ink)]'
                              : 'border-[var(--studio-border)] bg-transparent text-[var(--studio-muted)] line-through opacity-65'
                          }`}
                        >
                          {layer}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            {customShape?.importIssues && customShape.importIssues.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-white px-2 py-1.5 text-[11px] text-amber-900">
                {customShape.importIssues.length} öğe atlandı: {customShape.importIssues[0]}
              </div>
            )}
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

        <FormTabs value={form} change={setForm} catalog={stoneCatalog} ids={selectedSizeIds}/>
        <div className="mb-2 flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--studio-muted)]" aria-hidden="true" />
            <input
              type="search"
              aria-label="Taş kataloğunda ara"
              value={stoneQuery}
              onChange={(e) => setStoneQuery(e.target.value)}
              placeholder="Taş ara (SS10, 2.8)..."
              className="w-full rounded-lg border border-[var(--studio-border)] bg-white py-1 pl-7 pr-2 text-xs text-[var(--studio-ink)]"
            />
          </div>
          <button
            type="button"
            aria-pressed={stoneFilter === 'selected'}
            onClick={() => setStoneFilter((prev) => (prev === 'all' ? 'selected' : 'all'))}
            className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
              stoneFilter === 'selected'
                ? 'border-[var(--studio-accent)] bg-[var(--studio-accent-soft)] text-[var(--studio-accent-strong)]'
                : 'border-[var(--studio-border)] bg-white text-[var(--studio-muted)]'
            }`}
          >
            Seçili
          </button>
        </div>
        <div className="flex flex-col gap-1.5">
          {stoneCatalog
            .filter((s) => (s.form ?? 'round') === form)
            .filter((s) => stoneFilter === 'all' || selectedSizeIds.includes(s.id))
            .filter((s) => {
              const q = stoneQuery.trim().toLowerCase();
              if (!q) return true;
              return (
                s.ssCode.toLowerCase().includes(q) ||
                s.label.toLowerCase().includes(q) ||
                measure(s).toLowerCase().includes(q)
              );
            })
            .map((stone) => {
            const checked = selectedSizeIds.includes(stone.id);
            const checkboxId = `stone-size-${stone.id}`;
            return (
              <div key={stone.id} className="relative">
              <label
                htmlFor={checkboxId}
                className={`studio-transition studio-interactive flex cursor-pointer items-center gap-2.5 rounded-xl border pl-3 pr-10 py-2 ${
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
                    <span>{measure(stone)}</span>
                  </div>
                </div>
              </label>
              <button type="button" title="Ölçüyü düzenle" aria-label={stone.ssCode + ' ölçüsünü düzenle'}
                className="absolute right-1 top-1/2 -translate-y-1/2 rounded-lg p-2 hover:bg-[var(--studio-accent-soft)]"
                onClick={() => editor.current?.edit(stone.id)}>
                <Pencil size={15} aria-hidden="true"/>
              </button>
              </div>
            );
          })}
        </div>

        <StoneCatalogEditor key={form} form={form} ref={editor} catalog={stoneCatalog} onSave={onSaveStone} />
        {selectedSizeIds.length === 0 && (
          <p
            role="alert"
            className="mt-2 rounded-lg border border-red-200 bg-[var(--studio-danger-soft)] px-2.5 py-2 text-xs text-[var(--studio-danger)]"
          >
            Önizleme için en az bir taş boyu seçin.
          </p>
        )}
      </section>

      {onChangeRegions && (
        <>
          <hr className="border-[var(--studio-border)]" />
          <LayerRegionPanel
            regions={regions}
            catalog={stoneCatalog}
            defaultSizeIds={selectedSizeIds}
            defaultLayoutMode={selectedLayoutMode}
            onChangeRegions={onChangeRegions}
          />
        </>
      )}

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

        <div className="flex flex-col gap-1.5">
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
                className={`studio-transition flex items-start gap-2.5 rounded-xl border p-2 text-left ${
                  !mode.available
                    ? 'cursor-not-allowed border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] opacity-65'
                    : active
                      ? 'border-[var(--studio-accent)] bg-[var(--studio-accent-soft)]/60 ring-1 ring-[var(--studio-accent)]/35'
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
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                        active
                          ? 'bg-[var(--studio-accent)] text-white'
                          : mode.available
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



