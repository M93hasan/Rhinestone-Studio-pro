import { useMemo, useRef, useState } from 'react';
import { AlertCircle, Eye, Move } from 'lucide-react';
import type {
  PlacedStone,
  PlacementResult,
  Point2D,
  PreviewDisplayMode,
  ShapePreset,
  WorkerStatus,
} from '../types/studio';

interface PreviewCanvasProps {
  shape: ShapePreset;
  layoutModeName?: string;
  result: PlacementResult | null;
  status: WorkerStatus;
  errorMessage: string | null;
  displayMode: PreviewDisplayMode;
  zoom: number;
  onChangeZoom: (nextZoom: number) => void;
  pan: Point2D;
  onChangePan: (nextPan: Point2D) => void;
}

function ringToPath(ring: Point2D[], open = false): string {
  return ring.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ') + (open ? '' : ' Z');
}

export function PreviewCanvas({
  shape,
  layoutModeName,
  result,
  status,
  errorMessage,
  displayMode,
  zoom,
  onChangeZoom,
  pan,
  onChangePan,
}: PreviewCanvasProps) {
  const dragStartRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(
    null,
  );
  const [hoveredStone, setHoveredStone] = useState<PlacedStone | null>(null);

  const bounds = useMemo(() => {
    const allOuter = [shape.outer, ...(shape.extraComponents ?? []).map(c=>c.outer)].flat();
    const xs = allOuter.map((p) => p.x);
    const ys = allOuter.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const width = Math.max(1, maxX - minX);
    const height = Math.max(1, maxY - minY);
    return { minX, maxX, minY, maxY, width, height };
  }, [shape]);

  const viewBox = useMemo(() => {
    const pad = Math.max(bounds.width, bounds.height) * 0.16;
    const baseW = bounds.width + pad * 2;
    const baseH = bounds.height + pad * 2;
    const vw = baseW / zoom;
    const vh = baseH / zoom;
    const cx = bounds.minX + bounds.width / 2 - pan.x;
    const cy = bounds.minY + bounds.height / 2 - pan.y;
    return `${(cx - vw / 2).toFixed(2)} ${(cy - vh / 2).toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`;
  }, [bounds, zoom, pan]);

  const combinedPath = useMemo(() => {
    return [ringToPath(shape.outer, shape.isOpen), ...shape.holes.map(hole => ringToPath(hole))].join(' ');
  }, [shape]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragStartRef.current) return;
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const pad = Math.max(bounds.width, bounds.height) * 0.16;
    const baseW = bounds.width + pad * 2;
    const unitsPerPx = baseW / zoom / rect.width;
    const dx = (e.clientX - dragStartRef.current.clientX) * unitsPerPx;
    const dy = (e.clientY - dragStartRef.current.clientY) * unitsPerPx;
    onChangePan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const next = Math.min(6, Math.max(0.4, Number((zoom * factor).toFixed(2))));
    onChangeZoom(next);
  };

  const showStones = displayMode === 'stones' || displayMode === 'both';
  const showHoles = displayMode === 'holes' || displayMode === 'both';

  return (
    <main
      id="onizleme-alani"
      aria-label="Taş yerleşimi önizleme alanı"
      className="studio-canvas-frame relative flex flex-col overflow-hidden"
    >
      {/* Üst bilgi şeridi */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--studio-border)] bg-[var(--studio-surface)]/90 px-3.5 py-2 text-xs backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2 text-[var(--studio-muted)]">
          <Eye className="h-3.5 w-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
          <span className="font-medium text-[var(--studio-ink)]">{shape.name}</span>
          <span className="font-mono-num">
            ({shape.widthMm} × {shape.heightMm} mm)
          </span>
          {layoutModeName && (
            <span className="rounded-md border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--studio-ink)]">
              {layoutModeName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 text-[var(--studio-muted)]">
          <span className="inline-flex items-center gap-1">
            <Move className="h-3.5 w-3.5" aria-hidden="true" />
            Sürükle / Tekerlek ile yakınlaş
          </span>
          {result && (
            <span className="font-mono-num font-semibold text-[var(--studio-ink)]">
              {result.totalStones} taş
            </span>
          )}
        </div>
      </div>

      {/* Hata bannerı */}
      {errorMessage && (
        <div
          role="alert"
          className="mx-3.5 mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-[var(--studio-danger-soft)] px-3 py-2 text-xs text-[var(--studio-danger)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Hesaplama göstergesi */}
      {status === 'running' && (
        <div className="mx-3.5 mt-3 flex items-center gap-3 rounded-lg border border-amber-200 bg-[var(--studio-accent-soft)]/70 px-3 py-2 text-xs text-[var(--studio-accent-strong)]">
          <span className="font-medium">Yerleşim önizlemesi hesaplanıyor…</span>
          <progress className="h-1.5 w-28" aria-label="Yerleşim hesaplama durumu" />
        </div>
      )}

      {/* SVG Tuval */}
      <div className="relative flex-1 min-h-0">
        <svg
          id="onizleme-svg"
          role="img"
          aria-label={`${shape.name} şekli içinde ${result?.totalStones ?? 0} adet taş önizlemesi`}
          viewBox={viewBox}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className="block h-full w-full cursor-grab touch-none active:cursor-grabbing"
        >
          {/* Şekil dolgu ve dış sınır */}
          <path
            d={combinedPath}
            fill={shape.isOpen ? 'none' : '#ffffff'}
            fillOpacity="0.92"
            fillRule="evenodd"
            stroke="#5c5850"
            strokeWidth={0.45 / Math.sqrt(zoom)}
            strokeLinejoin="round"
          />
          {(shape.extraComponents ?? []).map((component, index) => (
            <path key={index} d={[ringToPath(component.outer),...component.holes.map(h=>ringToPath(h))].join(' ')}
              fill="#ffffff" fillOpacity="0.92" fillRule="evenodd" stroke="#5c5850"
              strokeWidth={0.45 / Math.sqrt(zoom)} strokeLinejoin="round" />
          ))}

          {/* İç boşluk vurgusu */}
          {shape.holes.map((hole, idx) => (
            <path
              key={`hole-${idx}`}
              d={ringToPath(hole)}
              fill="none"
              stroke="#9a9488"
              strokeWidth={0.38 / Math.sqrt(zoom)}
              strokeDasharray="1.4 1.1"
            />
          ))}

          {/* Yerleştirilmiş taşlar ve delikler */}
          {result?.stones.map((stone) => {
            const stoneR = stone.stoneDiameter / 2;
            const holeR = stone.holeDiameter / 2;
            return (
              <g
                key={stone.id}
                onPointerEnter={() => setHoveredStone(stone)}
                onPointerLeave={() => setHoveredStone((curr) => (curr?.id === stone.id ? null : curr))}
              >
                {showHoles && (
                  <circle
                    cx={stone.x}
                    cy={stone.y}
                    r={holeR}
                    fill="none"
                    stroke="#0f766e"
                    strokeWidth={0.28 / Math.sqrt(zoom)}
                    strokeDasharray={displayMode === 'both' ? '0.9 0.7' : undefined}
                  />
                )}

                {showStones && (
                  <>
                    <circle
                      cx={stone.x}
                      cy={stone.y}
                      r={stoneR}
                      fill={stone.colorHex}
                      fillOpacity={displayMode === 'both' ? 0.28 : 0.22}
                      stroke={stone.colorHex}
                      strokeWidth={0.3 / Math.sqrt(zoom)}
                    />
                    <circle
                      cx={stone.x}
                      cy={stone.y}
                      r={stoneR * 0.45}
                      fill="#ffffff"
                      fillOpacity="0.55"
                      stroke={stone.colorHex}
                      strokeOpacity="0.5"
                      strokeWidth={0.18 / Math.sqrt(zoom)}
                    />
                  </>
                )}

                {displayMode === 'holes' && (
                  <circle cx={stone.x} cy={stone.y} r={0.22} fill="#0f766e" />
                )}
              </g>
            );
          })}
        </svg>

        {/* Alt bilgi çubuğu */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2">
          <div className="rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)]/95 px-2.5 py-1.5 text-xs text-[var(--studio-ink)] shadow-sm">
            {hoveredStone ? (
              <span className="font-mono-num">
                <strong>{hoveredStone.ssCode}</strong> · Taş Ø {hoveredStone.stoneDiameter.toFixed(1)} mm ·
                Delik Ø {hoveredStone.holeDiameter.toFixed(1)} mm · ({hoveredStone.x.toFixed(1)},{' '}
                {hoveredStone.y.toFixed(1)})
              </span>
            ) : (
              <span className="text-[var(--studio-muted)]">
                Ölçüleri görmek için bir taşın üzerine gelin
              </span>
            )}
          </div>

          {status === 'ready' && result && (
            <div className="rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)]/95 px-2.5 py-1.5 text-[11px] font-medium text-[var(--studio-muted)] shadow-sm">
              {result.isMockPreview ? 'Örnek Önizleme Verisi' : 'Motor Çıktısı'}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}


