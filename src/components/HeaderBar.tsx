import { memo, useEffect, useRef } from 'react';
import { Download, KeyRound, Maximize2, RefreshCw, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import type { PreviewDisplayMode, WorkerStatus } from '../types/studio';
import { BrandGemIcon, DisplayModeIcon } from './icons/StudioIcons';

interface HeaderBarProps {
  shapeName: string;
  displayMode: PreviewDisplayMode;
  onChangeDisplayMode: (mode: PreviewDisplayMode) => void;
  zoomPercent: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
  onRerun: () => void;
  onOptimizeDensity: () => void;
  canOptimizeDensity: boolean;
  isOptimizing?: boolean;
  canExportSvg: boolean;
  exportReason: string | null;
  onExportSvg: () => void;
  onExportDxf: () => void;
  licenseLabel: string;
  licenseActive: boolean;
  onOpenLicenseDialog: () => void;
  status: WorkerStatus;
  announcement: string;
}

const DISPLAY_OPTIONS: { id: PreviewDisplayMode; label: string }[] = [
  { id: 'realistic', label: 'Gerçekçi taş' },
  { id: 'technical', label: 'Teknik taş' },
  { id: 'holes', label: 'Lazer kesim' },
  { id: 'both', label: 'Taş ve kesim' },
];

export const HeaderBar = memo(function HeaderBar({
  shapeName,
  displayMode,
  onChangeDisplayMode,
  zoomPercent,
  onZoomIn,
  onZoomOut,
  onFitView,
  onRerun,
  onOptimizeDensity,
  canOptimizeDensity,
  isOptimizing = false,
  canExportSvg,
  exportReason,
  onExportSvg,
  onExportDxf,
  licenseLabel,
  licenseActive,
  onOpenLicenseDialog,
  status,
  announcement,
}: HeaderBarProps) {
  const toolbarRef = useRef<HTMLDivElement>(null);

  // focusgroup özelliği desteklenmeyen tarayıcılar için tek Tab durağı + ok tuşları yedeği
  useEffect(() => {
    const bar = toolbarRef.current;
    if (!bar || 'focusGroup' in HTMLElement.prototype) return;

    const getItems = () =>
      Array.from(bar.querySelectorAll<HTMLButtonElement>('button[type="button"]'));

    const items = getItems();
    items.forEach((btn, idx) => {
      btn.tabIndex = idx === 0 ? 0 : -1;
    });

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLButtonElement;
      const currentItems = getItems();
      if (!currentItems.includes(target)) return;
      currentItems.forEach((btn) => {
        btn.tabIndex = btn === target ? 0 : -1;
      });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const currentItems = getItems();
      const active = document.activeElement as HTMLButtonElement | null;
      const index = active ? currentItems.indexOf(active) : -1;
      if (index === -1) return;

      const rtl = getComputedStyle(bar).direction === 'rtl';
      let nextIndex = -1;
      if (e.key === 'ArrowRight') nextIndex = (index + (rtl ? -1 : 1) + currentItems.length) % currentItems.length;
      else if (e.key === 'ArrowLeft') nextIndex = (index + (rtl ? 1 : -1) + currentItems.length) % currentItems.length;
      else if (e.key === 'Home') nextIndex = 0;
      else if (e.key === 'End') nextIndex = currentItems.length - 1;

      if (nextIndex !== -1) {
        e.preventDefault();
        currentItems[nextIndex]?.focus();
      }
    };

    bar.addEventListener('focusin', handleFocusIn);
    bar.addEventListener('keydown', handleKeyDown);
    return () => {
      bar.removeEventListener('focusin', handleFocusIn);
      bar.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--studio-border)] bg-[var(--studio-surface)] px-4 py-2.5">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--studio-accent-soft)] text-[var(--studio-accent-strong)] border border-amber-200">
          <BrandGemIcon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2">
            <h1 className="text-base font-semibold tracking-tight text-[var(--studio-ink)]">
              Rhinestone Studio Pro
            </h1>
            <span className="text-xs font-medium text-[var(--studio-muted)]">
              · {shapeName}
            </span>
          </div>
          <p className="text-xs text-[var(--studio-muted)]">
            Milimetre hassasiyetli taş dizim ve kesim şablonu stüdyosu
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          ref={toolbarRef}
          role="toolbar"
          aria-label="Önizleme ve tuval araçları"
          aria-controls="onizleme-svg"
          {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
          className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-1"
        >
          <div role="group" aria-label="Görünüm modu" className="flex items-center gap-1">
            {DISPLAY_OPTIONS.map((opt) => {
              const pressed = displayMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => onChangeDisplayMode(opt.id)}
                  className="studio-transition inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 text-xs font-medium text-[var(--studio-ink)] hover:bg-white"
                >
                  <DisplayModeIcon mode={opt.id} className="h-4 w-4 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <span
            role="separator"
            aria-orientation="vertical"
            className="mx-0.5 h-5 w-px bg-[var(--studio-border)]"
          />

          <div role="group" aria-label="Yakınlaştırma" className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Uzaklaştır"
              title="Uzaklaştır"
              onClick={onZoomOut}
              className="studio-transition inline-flex items-center justify-center rounded-lg border border-transparent px-2 py-1.5 text-[var(--studio-ink)] hover:bg-white"
            >
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            </button>
            <span
              className="font-mono-num min-w-[3.25rem] text-center text-xs font-medium text-[var(--studio-muted)]"
              aria-label={`Yakınlaştırma oranı yüzde ${zoomPercent}`}
            >
              %{zoomPercent}
            </span>
            <button
              type="button"
              aria-label="Yakınlaştır"
              title="Yakınlaştır"
              onClick={onZoomIn}
              className="studio-transition inline-flex items-center justify-center rounded-lg border border-transparent px-2 py-1.5 text-[var(--studio-ink)] hover:bg-white"
            >
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Ekrana sığdır"
              title="Ekrana sığdır"
              onClick={onFitView}
              className="studio-transition inline-flex items-center gap-1 rounded-lg border border-transparent px-2 py-1.5 text-xs font-medium text-[var(--studio-ink)] hover:bg-white"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sığdır</span>
            </button>
          </div>

          <span
            role="separator"
            aria-orientation="vertical"
            className="mx-0.5 h-5 w-px bg-[var(--studio-border)]"
          />

          <button
            type="button"
            onClick={onRerun}
            aria-disabled={status === 'running'}
            className="studio-transition inline-flex items-center gap-1.5 rounded-lg bg-[var(--studio-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--studio-accent-strong)] aria-disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${status === 'running' ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Yeniden Diz</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (canOptimizeDensity && !isOptimizing) onOptimizeDensity();
            }}
            aria-disabled={!canOptimizeDensity || isOptimizing}
            title="Mevcut taşlar, oranlar ve aralıklar korunarak en yüksek doluluğu hesapla"
            className="studio-transition inline-flex items-center gap-1.5 rounded-lg border border-[var(--studio-accent)] bg-[var(--studio-accent-soft)]/70 px-2.5 py-1.5 text-xs font-semibold text-[var(--studio-accent-strong)] hover:bg-[var(--studio-accent-soft)] aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Doluluğu Optimize Et</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (canExportSvg) onExportSvg();
            }}
            aria-disabled={!canExportSvg}
            title={exportReason ?? 'Gerçek taş ölçüleriyle milimetre SVG dosyası indir'}
            aria-describedby="svg-export-reason"
            className="studio-transition inline-flex items-center gap-1.5 rounded-lg border border-[var(--studio-border-strong)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--studio-ink)] hover:bg-[var(--studio-surface-subtle)] aria-disabled:cursor-not-allowed aria-disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5 text-[var(--studio-teal)]" aria-hidden="true" />
            <span>SVG İndir</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (canExportSvg) onExportDxf();
            }}
            aria-disabled={!canExportSvg}
            title={exportReason ?? 'Gerçek taş ölçüleriyle R2000 milimetre DXF dosyası indir'}
            aria-describedby="svg-export-reason"
            className="studio-transition inline-flex items-center gap-1.5 rounded-lg border border-[var(--studio-border-strong)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--studio-ink)] hover:bg-[var(--studio-surface-subtle)] aria-disabled:cursor-not-allowed aria-disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
            <span>DXF İndir</span>
          </button>
        </div>

          <button
            type="button"
            onClick={onOpenLicenseDialog}
            title="Lisans durumunu görüntüle veya anahtar gir"
            className={`studio-transition inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
              licenseActive
                ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900 hover:bg-emerald-100/70'
                : 'border-red-200 bg-red-50 text-[var(--studio-danger)] hover:bg-red-100/70'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{licenseLabel}</span>
          </button>

        <span id="svg-export-reason" className="text-xs text-[var(--studio-muted)]">
          {exportReason ?? 'Kesim öncesi ölçü ve makine ayarlarını doğrulayın.'}
        </span>
        <p role="status" aria-live="polite" className="visually-hidden">
          {announcement}
        </p>
      </div>
    </header>
  );
});



