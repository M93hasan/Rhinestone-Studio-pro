import { cursors, names, useCanvasInteraction } from './canvasInteraction';
import { stoneAt } from '../services/manualPlacement';
import { StrokeTools } from './StrokeTools';
import { profile } from '../../engine/stone-profile.mjs';
import { measure } from '../services/forms';
import { SelectionTools } from './SelectionTools';
import { GradientHandles } from './GradientHandles';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTools, type CanvasToolProps } from './CanvasTools';
import { manualStone, blockedReason } from '../services/manualPlacement';
import { AlertCircle, Eye, Move } from 'lucide-react';
import {
  CrystalSpriteCache,
  computeViewportTransform,
  drawHoveredStoneRing,
  renderStonesOnCanvas,
} from '../services/crystalRenderer';
import type { ProductMockupConfig } from '../services/productMockup';
import type {
  OptimizationProgress,
  PlacedStone,
  PlacementResult,
  Point2D,
  PreviewDisplayMode,
  ShapePreset,
  WorkerStatus,
} from '../types/studio';

interface PreviewCanvasProps {
  tools?: CanvasToolProps;
  editPoint?: (point: Point2D) => void;
  shape: ShapePreset;
  layoutModeName?: string;
  result: PlacementResult | null;
  status: WorkerStatus;
  optimizationProgress?: OptimizationProgress | null;
  errorMessage: string | null;
  displayMode: PreviewDisplayMode;
  zoom: number;
  onChangeZoom: (nextZoom: number) => void;
  pan: Point2D;
  onChangePan: (nextPan: Point2D) => void;
  mockup?: ProductMockupConfig | null;
}

function ringToPath(ring: Point2D[], open = false): string {
  return ring.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ') + (open ? '' : ' Z');
}

const HOVER_CELL_MM = 6;

export const PreviewCanvas = memo(function PreviewCanvas({
  shape,
  layoutModeName,
  result,
  status,
  optimizationProgress,
  errorMessage,
  displayMode,
  zoom,
  onChangeZoom,
  pan,
  onChangePan,
  tools,
  editPoint,
  mockup,
}: PreviewCanvasProps) {
  const editing = tools && (tools.tool === 'add' || tools.tool === 'erase') && tools.ready;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseLayerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spriteCacheRef = useRef<CrystalSpriteCache | null>(null);
  const [resetMode, setResetMode] = useState(0);
  const [selection, setSelection] = useState({ count: 0, size: '', mode: 'Seçim' });
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

  if (!spriteCacheRef.current) {
    spriteCacheRef.current = new CrystalSpriteCache();
  }

  const bounds = useMemo(() => {
    const allPoints: Point2D[] = [
      ...shape.outer,
      ...(shape.extraComponents ?? []).flatMap((c) => c.outer),
      ...(shape.detailContours ?? []).flatMap((d) => d.points),
      ...(shape.openPaths ?? []).flatMap((p) => p.points),
      ...(shape.auxMarks ?? []).map((m) => m.point),
    ];
    const xs = allPoints.map((p) => p.x);
    const ys = allPoints.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const width = Math.max(1, maxX - minX);
    const height = Math.max(1, maxY - minY);
    return { minX, maxX, minY, maxY, width, height };
  }, [shape]);

  const viewBoxBox = useMemo(() => {
    const pad = Math.max(bounds.width, bounds.height) * 0.16;
    const baseW = bounds.width + pad * 2;
    const baseH = bounds.height + pad * 2;
    const vw = baseW / zoom;
    const vh = baseH / zoom;
    const cx = bounds.minX + bounds.width / 2 - pan.x;
    const cy = bounds.minY + bounds.height / 2 - pan.y;
    return {
      vx: cx - vw / 2,
      vy: cy - vh / 2,
      vw,
      vh,
      str: `${cx - vw / 2} ${cy - vh / 2} ${vw} ${vh}`,
    };
  }, [bounds, zoom, pan]);

  const combinedPath = useMemo(() => {
    return [ringToPath(shape.outer, shape.isOpen), ...shape.holes.map((hole) => ringToPath(hole))].join(' ');
  }, [shape]);

  const tool = tools?.tool ?? 'pan';
  const {
    point: cursor,
    moving,
    space,
    menu,
    close,
    cancel,
  } = useCanvasInteraction(
    stageRef,
    viewBoxBox,
    tool,
    zoom,
    pan,
    onChangeZoom,
    onChangePan,
    editing ? editPoint : undefined,
  );
  const candidate = cursor && editing && tool === 'add' ? manualStone(cursor, tools.size, 'cursor') : null;
  const allowed = candidate && tools && !blockedReason(shape, tools.settings, result?.stones ?? [], candidate);
  const hoverGrid = useMemo(() => {
    const grid = new Map<string, PlacedStone[]>();
    for (const s of result?.stones ?? []) {
      const radius = Math.max(s.stoneDiameter, s.holeDiameter) / 2;
      for (
        let x = Math.floor((s.x - radius) / HOVER_CELL_MM);
        x <= Math.floor((s.x + radius) / HOVER_CELL_MM);
        x++
      )
        for (
          let y = Math.floor((s.y - radius) / HOVER_CELL_MM);
          y <= Math.floor((s.y + radius) / HOVER_CELL_MM);
          y++
        ) {
          const key = x + ',' + y;
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key)!.push(s);
        }
    }
    return grid;
  }, [result?.stones]);
  const hoveredStone =
    cursor && tool !== 'add' && tool !== 'brush'
      ? stoneAt(
          hoverGrid.get(Math.floor(cursor.x / HOVER_CELL_MM) + ',' + Math.floor(cursor.y / HOVER_CELL_MM)) ?? [],
          cursor,
        )
      : undefined;
  const hit = menu && stoneAt(result?.stones ?? [], menu.point);
  const selecting = tool === 'select' && !!result;
  const active = space || moving ? names.pan : selecting ? selection.mode : names[tool];
  const invalid =
    (selecting && selection.mode === 'Taşıma' && hoveredStone?.locked) ||
    (candidate && !allowed) ||
    (tool === 'erase' && hoveredStone && (hoveredStone.locked || hoveredStone.groupId)) ||
    (!tools?.ready && ['erase', 'add', 'brush', 'select'].includes(tool));
  const pointer = moving
    ? 'grabbing'
    : space
      ? 'grab'
      : invalid
        ? 'not-allowed'
        : selecting && selection.mode === 'Kement'
          ? cursors.lasso
          : selecting && selection.mode === 'Çerçeve'
            ? cursors.add
            : selecting && (hoveredStone || selection.mode === 'Taşıma')
              ? 'move'
              : cursors[tool];
  function fit() {
    onChangePan({ x: 0, y: 0 });
    onChangeZoom(1);
  }
  function magnify() {
    onChangeZoom(Math.min(6, zoom * 1.25));
  }
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setStageSize((prev) =>
        prev.width === Math.round(rect.width) && prev.height === Math.round(rect.height)
          ? prev
          : { width: Math.round(rect.width), height: Math.round(rect.height) },
      );
    };

    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Render stone base layer into offscreen cache only when geometry/view changes
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const width = stageSize.width || Math.round(stage.getBoundingClientRect().width);
    const height = stageSize.height || Math.round(stage.getBoundingClientRect().height);
    if (width <= 0 || height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    if (!baseLayerCanvasRef.current) {
      baseLayerCanvasRef.current = document.createElement('canvas');
    }
    const baseCanvas = baseLayerCanvasRef.current;
    if (baseCanvas.width !== targetW || baseCanvas.height !== targetH) {
      baseCanvas.width = targetW;
      baseCanvas.height = targetH;
    }

    const baseCtx = baseCanvas.getContext('2d');
    const ctx = canvas.getContext('2d');
    if (!baseCtx || !ctx || !spriteCacheRef.current) return;

    const transform = computeViewportTransform(viewBoxBox, width, height);
    const rafId = window.requestAnimationFrame(() => {
      if (!spriteCacheRef.current) return;
      renderStonesOnCanvas(
        baseCtx,
        result?.stones ?? [],
        displayMode,
        transform,
        dpr,
        spriteCacheRef.current,
        null,
      );
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(baseCanvas, 0, 0);
      ctx.restore();
      if (hoveredStone) {
        drawHoveredStoneRing(ctx, hoveredStone, transform, dpr);
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [result?.stones, displayMode, viewBoxBox, stageSize]);

  // Fast hover-only overlay composite without redrawing crystals
  useEffect(() => {
    const canvas = canvasRef.current;
    const baseCanvas = baseLayerCanvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !baseCanvas || !stage || baseCanvas.width <= 0 || baseCanvas.height <= 0) return;

    const width = stageSize.width || Math.round(stage.getBoundingClientRect().width);
    const height = stageSize.height || Math.round(stage.getBoundingClientRect().height);
    if (width <= 0 || height <= 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const transform = computeViewportTransform(viewBoxBox, width, height);

    const rafId = window.requestAnimationFrame(() => {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(baseCanvas, 0, 0);
      ctx.restore();
      if (hoveredStone) {
        drawHoveredStoneRing(ctx, hoveredStone, transform, dpr);
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [hoveredStone, viewBoxBox, stageSize]);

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
            Space + sürükle · Tekerlekle yakınlaş
          </span>
          {result && (
            <span className="font-mono-num font-semibold text-[var(--studio-ink)]">{result.totalStones} taş</span>
          )}
        </div>
      </div>

      {tools && (
        <CanvasTools
          {...tools}
          select={(next) => {
            if (next === 'select') setResetMode((v) => v + 1);
            tools.select(next);
          }}
          fit={fit}
          magnify={magnify}
        />
      )}
      {tools &&
        (tools.tool === 'measure' || (tools.tool === 'brush' && !shape.isOpen)) &&
        stageRef.current &&
        result &&
        stageSize.width > 0 &&
        stageSize.height > 0 && (
          <StrokeTools
            key={tools.tool + shape.id}
            stage={stageRef.current}
            tools={tools}
            viewBox={viewBoxBox.str}
            shape={shape}
            stones={result.stones}
            cursor={cursor}
            cancel={cancel}
            scale={computeViewportTransform(viewBoxBox, stageSize.width, stageSize.height).scale}
          />
        )}
      {tools?.tool === 'select' && stageRef.current && result && stageSize.width > 0 && stageSize.height > 0 && (
        <SelectionTools
          resetMode={resetMode}
          cancel={cancel}
          report={setSelection}
          stage={stageRef.current}
          viewBox={viewBoxBox.str}
          shape={shape}
          tools={tools}
          stones={result.stones}
          scale={computeViewportTransform(viewBoxBox, stageSize.width, stageSize.height).scale}
        />
      )}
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

      {/* Yerleşim uyumluluk uyarısı */}
      {!errorMessage && result?.layoutWarning && (
        <div
          role="status"
          className="mx-3.5 mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{result.layoutWarning}</span>
        </div>
      )}

      {/* SVG Tuval + Yüksek Performanslı Kristal Canvas Katmanı */}
      <div className="relative flex-1 min-h-0">
        <div
          ref={stageRef}
          style={{ cursor: pointer }}
          className="absolute inset-0 select-none touch-none overflow-hidden"
        >
          {status === 'running' && (
            <div className="pointer-events-none absolute left-3.5 top-3 z-20 flex items-center gap-3 rounded-lg border border-amber-200 bg-[var(--studio-accent-soft)]/95 px-3 py-1.5 text-xs text-[var(--studio-accent-strong)] shadow-sm">
              <span className="font-medium">
                {optimizationProgress
                  ? `Optimizasyon: %${Math.round(optimizationProgress.progressPercent)} (${optimizationProgress.currentVariant}/${optimizationProgress.totalVariants})`
                  : 'Yerleşim önizlemesi hesaplanıyor…'}
              </span>
              <progress
                className="studio-progress h-1.5 w-24"
                max={100}
                value={optimizationProgress ? Math.round(optimizationProgress.progressPercent) : undefined}
                aria-label="Yerleşim hesaplama durumu"
              />
            </div>
          )}

          <svg
            id="onizleme-svg"
            role="img"
            aria-label={`${shape.name} şekli içinde ${result?.totalStones ?? 0} adet taş önizlemesi`}
            viewBox={viewBoxBox.str}
            className="block h-full w-full"
          >
            {mockup?.visible && mockup.dataUrl && (() => {
              const cx = bounds.minX + bounds.width / 2 + mockup.offsetXMm;
              const cy = bounds.minY + bounds.height / 2 + mockup.offsetYMm;
              const imgW = bounds.width * (mockup.scalePct / 100);
              const imgH = bounds.height * (mockup.scalePct / 100);
              return (
                <image
                  href={mockup.dataUrl}
                  x={cx - imgW / 2}
                  y={cy - imgH / 2}
                  width={imgW}
                  height={imgH}
                  opacity={mockup.opacity / 100}
                  preserveAspectRatio="xMidYMid meet"
                  transform={mockup.rotationDeg ? `rotate(${mockup.rotationDeg} ${cx} ${cy})` : undefined}
                />
              );
            })()}
            {/* Şekil dolgu ve dış sınır */}
            <path
              d={combinedPath}
              fill={shape.isOpen ? 'none' : '#ffffff'}
              fillOpacity={mockup?.visible && mockup.dataUrl ? '0.2' : '0.92'}
              fillRule="evenodd"
              stroke="#5c5850"
              strokeWidth={0.45 / Math.sqrt(zoom)}
              strokeLinejoin="round"
            />
            {(shape.extraComponents ?? []).map((component, index) => (
              <path
                key={index}
                d={[ringToPath(component.outer), ...component.holes.map((h) => ringToPath(h))].join(' ')}
                fill="#ffffff"
                fillOpacity="0.92"
                fillRule="evenodd"
                stroke="#5c5850"
                strokeWidth={0.45 / Math.sqrt(zoom)}
                strokeLinejoin="round"
              />
            ))}

            {/* İç boşluk vurgusu */}
            {[...shape.holes, ...(shape.extraComponents ?? []).flatMap((c) => c.holes)].map((hole, idx) => (
              <path
                key={`hole-${idx}`}
                d={ringToPath(hole)}
                fill="none"
                stroke="#9a9488"
                strokeWidth={0.38 / Math.sqrt(zoom)}
                strokeDasharray="1.4 1.1"
              />
            ))}

            {/* CAD detay konturları (DXF/SVG iç ve üst üste detaylar) */}
            {(shape.detailContours ?? []).map((detail, idx) => (
              <path
                key={`detail-${idx}`}
                data-detail-contour={idx}
                d={ringToPath(detail.points)}
                fill="none"
                stroke={detail.strokeHex ?? '#0f766e'}
                strokeWidth={0.36 / Math.sqrt(zoom)}
                strokeLinejoin="round"
              />
            ))}

            {/* Açık çizgi ve işaret yolları */}
            {(shape.openPaths ?? []).map((openPath, idx) => (
              <path
                key={`open-path-${idx}`}
                data-open-path={idx}
                d={ringToPath(openPath.points, true)}
                fill="none"
                stroke={openPath.strokeHex ?? '#b45309'}
                strokeWidth={0.42 / Math.sqrt(zoom)}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

            {/* Yardımcı CAD işaretleri (POINT, TEXT, MTEXT) */}
            {(shape.auxMarks ?? []).map((mark, idx) => {
              if (mark.kind === 'point') {
                const r = 0.55 / Math.sqrt(zoom);
                return (
                  <g
                    key={`aux-${idx}`}
                    data-aux-mark="point"
                    stroke="#475569"
                    strokeWidth={0.25 / Math.sqrt(zoom)}
                  >
                    <line x1={mark.point.x - r} y1={mark.point.y} x2={mark.point.x + r} y2={mark.point.y} />
                    <line x1={mark.point.x} y1={mark.point.y - r} x2={mark.point.x} y2={mark.point.y + r} />
                  </g>
                );
              }
              const fontSize = Math.max(1.2, mark.heightMm || 2.5);
              return (
                <text
                  key={`aux-${idx}`}
                  data-aux-mark={mark.kind}
                  x={mark.point.x}
                  y={mark.point.y}
                  fontSize={fontSize}
                  fill="#475569"
                  transform={
                    mark.rotationDeg ? `rotate(${-mark.rotationDeg} ${mark.point.x} ${mark.point.y})` : undefined
                  }
                >
                  {mark.text}
                </text>
              );
            })}
          </svg>

          <canvas
            ref={canvasRef}
            aria-hidden="true"
            data-display-mode={displayMode}
            className="pointer-events-none absolute inset-0 block h-full w-full"
          />

          {/* Alt bilgi çubuğu */}
          {tools?.tool === 'gradient' &&
            tools.settings.layoutMode === 'density-gradient' &&
            stageSize.width > 0 &&
            stageSize.height > 0 && (
              <GradientHandles
                cancel={cancel}
                shape={shape}
                tools={tools}
                viewBox={viewBoxBox.str}
                scale={computeViewportTransform(viewBoxBox, stageSize.width, stageSize.height).scale}
              />
            )}
          {candidate && (
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
              viewBox={viewBoxBox.str}
            >
              {candidate.form && candidate.form !== 'round' ? (
                <polygon
                  points={profile(candidate.form, candidate.width!, candidate.height!)
                    .points.map((p) => p.x + candidate.x + ',' + (p.y + candidate.y))
                    .join(' ')}
                  fill={allowed ? '#10b981' : '#ef4444'}
                  fillOpacity=".22"
                  stroke={allowed ? '#047857' : '#dc2626'}
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              ) : (
                <circle
                  cx={candidate.x}
                  cy={candidate.y}
                  r={candidate.stoneDiameter / 2}
                  fill={allowed ? '#10b981' : '#ef4444'}
                  fillOpacity=".22"
                  stroke={allowed ? '#047857' : '#dc2626'}
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>
          )}
        </div>
        {menu && (
          <div
            data-canvas-menu
            role="group"
            aria-label="Tuval işlemleri"
            style={{ left: menu.x, top: menu.y }}
            className="absolute z-30 grid w-44 max-h-full overflow-auto rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] p-1 text-sm shadow-lg [&>button]:p-2 [&>button]:text-left [&>button:hover]:bg-[var(--studio-accent-soft)]"
            onClick={close}
          >
            {tools && hit && (
              <button
                onClick={() => {
                  tools.choose(hit.sizeId);
                  tools.select('add');
                }}
              >
                {hit.ssCode} ile ekle
              </button>
            )}
            {tools && hit && (
              <button
                disabled={!tools.ready || !!hit.locked || !!hit.groupId}
                onClick={() => tools.commit([{ kind: 'erase', stone: hit }])}
              >
                Bu taşı sil
              </button>
            )}
            {tools && !hit && <button onClick={() => tools.select('add')}>Taş ekle</button>}
            {tools && <button onClick={() => tools.select('select')}>Seç ve düzenle</button>}
            <button onClick={fit}>Ekrana sığdır</button>
          </div>
        )}
      </div>
      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-xs tabular-nums"
        aria-label="Tuval bilgileri"
      >
        <strong>{active}</strong>
        <span>%{Math.round(zoom * 100)}</span>
        <span>{cursor ? `X ${cursor.x.toFixed(2)} · Y ${cursor.y.toFixed(2)} mm` : 'X — · Y — mm'}</span>
        {selecting && (
          <span>
            {selection.count} seçili {selection.size}
          </span>
        )}
        {tools && (tool === 'add' || tool === 'brush') ? (
          <span>
            {tools.size.ssCode} · {measure(tools.size)}
          </span>
        ) : (
          hoveredStone &&
          (!selecting || !selection.count) && (
            <span>
              {hoveredStone.ssCode} · {measure(hoveredStone)}
            </span>
          )
        )}
        {status === 'ready' && result && (
          <span className="ml-auto text-[var(--studio-muted)]">
            {result.isMockPreview ? 'Örnek Önizleme Verisi' : 'Motor Çıktısı'}
          </span>
        )}
      </div>
    </main>
  );
});
