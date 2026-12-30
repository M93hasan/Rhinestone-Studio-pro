import { useEffect } from 'react';
import { measure } from '../services/forms';
import { ToolButton } from './ToolButton';
import { ignoreKey } from './canvasInteraction';
import {
  ZoomIn,
  Maximize,
  MoveUpRight,
  Brush,
  Ruler,
  MousePointer2,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eraser,
  Hand,
  PlusCircle,
  Redo2,
  Undo2,
} from 'lucide-react';
import type { EditTool, Edit } from '../services/manualPlacement';
import type { PlacementSettings, StoneSizeSpec } from '../types/studio';

export interface CanvasToolProps {
  tool: EditTool;
  commit: (batch: Edit[]) => void;
  serial: () => number;
  select: (tool: EditTool) => void;
  size: StoneSizeSpec;
  catalog: StoneSizeSpec[];
  choose: (id: string) => void;
  settings: PlacementSettings;
  update: (patch: Partial<PlacementSettings>) => void;
  undo?: () => void;
  redo?: () => void;

  ready: boolean;
  open: boolean;
  message: string;
}

export function CanvasTools({
  tool,
  select,
  size,
  catalog,
  choose,
  settings,
  update,
  undo,
  redo,
  ready,
  open,
  message,
  fit,
  magnify,
}: CanvasToolProps & { fit: () => void; magnify: () => void }) {
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (ignoreKey(e)) return;
      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.repeat) {
        const keys: Record<string, EditTool> = {
          v: 'select',
          h: 'pan',
          a: 'add',
          e: 'erase',
          b: 'brush',
          m: 'measure',
        };
        const next = keys[e.key.toLowerCase()];
        if (next && !(open && next === 'brush')) {
          e.preventDefault();
          select(next);
        }
      }
      if (!ready || !(e.metaKey || e.ctrlKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'z' || key === 'y') {
        e.preventDefault();
        if (key === 'y' || e.shiftKey) redo?.();
        else undo?.();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [tool, select, undo, redo, ready, open]);
  const gradient = settings.layoutMode === 'density-gradient';
  const mixed = settings.layoutMode === 'free-mix';
  const strength = Math.abs((settings.startDensity ?? 100) - (settings.endDensity ?? 20));
  return (
    <div className="canvas-tools">
      <div className="canvas-row">
        <div role="group" aria-label="Gezinme" className="flex gap-1">
          <ToolButton
            icon={MousePointer2}
            label="Seç ve düzenle"
            shortcut="V"
            aria-pressed={tool === 'select'}
            onClick={() => select('select')}
          />
          <ToolButton
            icon={Hand}
            label="Kaydır"
            shortcut="H / Space"
            aria-pressed={tool === 'pan'}
            onClick={() => select('pan')}
          />
          <ToolButton icon={ZoomIn} label="Yakınlaştır" onClick={magnify} />
          <ToolButton icon={Maximize} label="Ekrana sığdır" onClick={fit} />
        </div>
        <div
          role="group"
          aria-label="Taş düzenleme"
          className="flex gap-1 border-l border-[var(--studio-border)] pl-1"
        >
          <ToolButton
            icon={PlusCircle}
            label="Taş ekle"
            shortcut="A"
            aria-pressed={tool === 'add'}
            onClick={() => select('add')}
          />
          <ToolButton
            icon={Eraser}
            label="Sil"
            shortcut="E"
            aria-pressed={tool === 'erase'}
            onClick={() => select('erase')}
          />
          {!open && (
            <ToolButton
              icon={Brush}
              label="Fırça"
              shortcut="B"
              aria-pressed={tool === 'brush'}
              onClick={() => select('brush')}
            />
          )}
        </div>
        <div
          role="group"
          aria-label="Yardımcı araçlar"
          className="flex gap-1 border-l border-[var(--studio-border)] pl-1"
        >
          <ToolButton
            icon={Ruler}
            label="Ölç"
            shortcut="M"
            aria-pressed={tool === 'measure'}
            onClick={() => select('measure')}
          />
          {!open && gradient && (
            <ToolButton
              icon={MoveUpRight}
              label="Geçiş çiz"
              aria-pressed={tool === 'gradient'}
              onClick={() => select('gradient')}
            />
          )}
          <ToolButton
            icon={Undo2}
            disabled={!undo || !ready}
            label="Taş düzenlemesini geri al"
            shortcut="Ctrl+Z"
            onClick={undo}
          />
          <ToolButton
            icon={Redo2}
            disabled={!redo || !ready}
            label="Taş düzenlemesini yinele"
            shortcut="Ctrl+Y"
            onClick={redo}
          />
        </div>
        {(tool === 'add' || tool === 'brush') && (
          <select aria-label="Elle eklenecek taş boyu" value={size.id} onChange={(e) => choose(e.target.value)}>
            {catalog.map((s) => (
              <option key={s.id} value={s.id}>
                {s.ssCode} · {measure(s)}
              </option>
            ))}
          </select>
        )}
      </div>
      {!open && ((gradient && tool === 'gradient') || (mixed && tool === 'pan')) && (
        <div className="canvas-row">
          {gradient && (
            <>
              <button
                onClick={() =>
                  update({ startDensity: settings.endDensity ?? 20, endDensity: settings.startDensity ?? 100 })
                }
              >
                Ters çevir
              </button>
              {(
                [
                  ['right', 'Sağa', ArrowRight],
                  ['left', 'Sola', ArrowLeft],
                  ['down', 'Aşağı', ArrowDown],
                  ['up', 'Yukarı', ArrowUp],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  title={label}
                  aria-label={label + ' seyrelt'}
                  aria-pressed={!settings.gradientAxis && (settings.gradientDirection ?? 'right') === id}
                  onClick={() => update({ gradientDirection: id, gradientAxis: undefined })}
                >
                  <Icon />
                </button>
              ))}
              <label className="flex items-center gap-2">
                Geçiş
                <input
                  type="range"
                  aria-label="Seyreltme miktarı"
                  className="w-24"
                  min={0}
                  max={100}
                  step={5}
                  value={strength}
                  onChange={(e) =>
                    update(
                      (settings.startDensity ?? 100) < (settings.endDensity ?? 20)
                        ? { startDensity: 100 - Number(e.target.value), endDensity: 100 }
                        : { startDensity: 100, endDensity: 100 - Number(e.target.value) },
                    )
                  }
                />
                %{strength}
              </label>
            </>
          )}
          {mixed && (
            <>
              <label className="flex items-center gap-2">
                Doğal dağınık
                <input
                  type="range"
                  className="w-24"
                  min={0}
                  max={100}
                  step={5}
                  value={settings.dispersion ?? 0}
                  onChange={(e) => update({ dispersion: Number(e.target.value) })}
                />{' '}
                %{settings.dispersion ?? 0}
              </label>
            </>
          )}
          {mixed && (
            <button
              aria-pressed={!!settings.spreadLarge}
              onClick={() => update({ spreadLarge: !settings.spreadLarge })}
            >
              Büyük taşları dağıt
            </button>
          )}
        </div>
      )}
      {gradient && tool === 'gradient' && (
        <div className="canvas-hint">Geçişi çizmek için sürükle. Uçlardan yönü ve uzunluğu değiştir.</div>
      )}
      {(tool === 'add' || tool === 'erase') && (
        <div aria-live="polite" className="canvas-hint">
          {!ready
            ? 'Hesaplama tamamlanınca düzenleyebilirsin.'
            : message ||
              (tool === 'add'
                ? 'Boş bir noktaya dokun. Yeşil halka taşın sığdığını gösterir.'
                : 'Silmek istediğin taşın üzerine dokun.')}
        </div>
      )}
    </div>
  );
}
