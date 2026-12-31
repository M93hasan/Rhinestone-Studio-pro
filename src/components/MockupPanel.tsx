import { useRef } from 'react';
import { Eye, EyeOff, ImagePlus, Trash2 } from 'lucide-react';
import { DEFAULT_MOCKUP_CONFIG, type ProductMockupConfig } from '../services/productMockup';

interface MockupPanelProps {
  mockup: ProductMockupConfig | null;
  onChangeMockup: (next: ProductMockupConfig | null) => void;
}

export function MockupPanel({ mockup, onChangeMockup }: MockupPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl.startsWith('data:image/')) return;
      onChangeMockup({
        ...DEFAULT_MOCKUP_CONFIG,
        dataUrl,
        fileName: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  return (
    <section aria-labelledby="heading-mockup" className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="heading-mockup"
          className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]"
        >
          <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ürün / Ayakkabı Önizleme</span>
        </h2>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label="Ürün veya ayakkabı fotoğrafı seç"
          className="visually-hidden"
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="studio-interactive rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--studio-ink)]"
        >
          Fotoğraf Yükle
        </button>
      </div>

      {!mockup ? (
        <p className="text-xs text-[var(--studio-muted)]">
          Gerçek ayakkabı veya ürün fotoğrafı yükleyip taşları üzerinde önizleyin. Görseller yalnızca cihazınızda saklanır.
        </p>
      ) : (
        <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-semibold text-[var(--studio-ink)]">{mockup.fileName}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={mockup.visible ? 'Ürün fotoğrafını gizle' : 'Ürün fotoğrafını göster'}
                onClick={() => onChangeMockup({ ...mockup, visible: !mockup.visible })}
                className="rounded p-1 hover:bg-white"
              >
                {mockup.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-[var(--studio-muted)]" />}
              </button>
              <button
                type="button"
                aria-label="Ürün fotoğrafını kaldır"
                onClick={() => onChangeMockup(null)}
                className="rounded p-1 text-[var(--studio-danger)] hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <label className="flex flex-col gap-1">
            <span className="flex justify-between">
              <span>Şeffaflık</span>
              <span className="font-mono-num font-semibold">%{mockup.opacity}</span>
            </span>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={mockup.opacity}
              onChange={(e) => onChangeMockup({ ...mockup, opacity: Number(e.target.value) })}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="flex justify-between">
              <span>Görsel Ölçeği</span>
              <span className="font-mono-num font-semibold">%{mockup.scalePct}</span>
            </span>
            <input
              type="range"
              min={20}
              max={300}
              step={5}
              value={mockup.scalePct}
              onChange={(e) => onChangeMockup({ ...mockup, scalePct: Number(e.target.value) })}
            />
          </label>

          <div className="grid grid-cols-3 gap-1.5">
            <label className="flex flex-col gap-0.5 text-[11px] text-[var(--studio-muted)]">
              <span>X (mm)</span>
              <input
                type="number"
                step={1}
                value={mockup.offsetXMm}
                onChange={(e) => onChangeMockup({ ...mockup, offsetXMm: Number(e.target.value) || 0 })}
                className="font-mono-num rounded border border-[var(--studio-border)] bg-white px-1.5 py-1 text-xs text-[var(--studio-ink)]"
              />
            </label>
            <label className="flex flex-col gap-0.5 text-[11px] text-[var(--studio-muted)]">
              <span>Y (mm)</span>
              <input
                type="number"
                step={1}
                value={mockup.offsetYMm}
                onChange={(e) => onChangeMockup({ ...mockup, offsetYMm: Number(e.target.value) || 0 })}
                className="font-mono-num rounded border border-[var(--studio-border)] bg-white px-1.5 py-1 text-xs text-[var(--studio-ink)]"
              />
            </label>
            <label className="flex flex-col gap-0.5 text-[11px] text-[var(--studio-muted)]">
              <span>Açı (°)</span>
              <input
                type="number"
                min={-180}
                max={180}
                step={1}
                value={mockup.rotationDeg}
                onChange={(e) => onChangeMockup({ ...mockup, rotationDeg: Number(e.target.value) || 0 })}
                className="font-mono-num rounded border border-[var(--studio-border)] bg-white px-1.5 py-1 text-xs text-[var(--studio-ink)]"
              />
            </label>
          </div>
        </div>
      )}
    </section>
  );
}
