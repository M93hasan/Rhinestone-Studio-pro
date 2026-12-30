import { containsPoint } from '../services/editGeometry';
import { orientedProfile } from '../../engine/stone-profile.mjs';
import { ToolButton } from './ToolButton';
import { ignoreKey } from './canvasInteraction';
import {
  SquareDashed,
  Lasso,
  Layers,
  Group,
  Ungroup,
  Lock,
  Unlock,
  AlignVerticalJustifyCenter,
  AlignHorizontalJustifyCenter,
  AlignHorizontalSpaceBetween,
  AlignVerticalSpaceBetween,
  Move,
  RotateCw,
  FlipHorizontal,
  FlipVertical,
  Scaling,
  Copy,
  Trash2,
  CheckCheck,
  X,
} from 'lucide-react';
import { measure } from '../services/forms';
import { memo, useEffect, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { CanvasToolProps } from './CanvasTools';
import type { PlacedStone, Point2D, ShapePreset } from '../types/studio';
import { stoneAt } from '../services/manualPlacement';
import { center, transformSelection, type Transform } from '../services/selection';

type Drag = { start: Point2D; end: Point2D; move: boolean; extend: boolean; screen: Point2D; path?: Point2D[] };

export const SelectionTools = memo(function SelectionTools({
  tools,
  stones,
  shape,
  stage,
  viewBox,
  scale,
  cancel,
  report,
  resetMode,
}: {
  resetMode: number;
  cancel: number;
  report: (state: { count: number; size: string; mode: string }) => void;
  tools: CanvasToolProps;
  stones: PlacedStone[];
  shape: ShapePreset;
  stage: HTMLElement;
  viewBox: string;
  scale: number;
}) {
  const [ids, setIds] = useState<string[]>([]);
  const [mode, setMode] = useState<'Seçim' | 'Kement' | 'Çerçeve' | 'Taşıma'>('Seçim');
  useEffect(() => {
    setMode('Seçim');
    setCopy(false);
    setExtendSelection(false);
  }, [resetMode]);
  const lasso = mode === 'Kement';
  const [extendSelection, setExtendSelection] = useState(false);
  const [angle, setAngle] = useState(90);
  const [copy, setCopy] = useState(false);
  const [drag, setDrag] = useState<Drag>();
  const [message, setMessage] = useState('');
  const [sizeId, setSizeId] = useState(tools.size.id);
  const selectedIds = new Set(ids);
  const groups = new Set(
    stones
      .filter((s) => selectedIds.has(s.id))
      .map((s) => s.groupId)
      .filter(Boolean),
  );
  const selected = stones.filter((s) => selectedIds.has(s.id) || (s.groupId && groups.has(s.groupId)));
  const locked = selected.some((s) => s.locked);
  for (const s of selected) selectedIds.add(s.id);
  const size = tools.catalog.find((s) => s.id === sizeId) ?? tools.size;
  useEffect(() => {
    setIds([]);
    setDrag(undefined);
    setCopy(false);
    setMessage('');
  }, [shape, tools.settings]);
  const label =
    selected.length && selected.every((s) => s.sizeId === selected[0].sizeId)
      ? selected[0].ssCode + ' · ' + measure(selected[0])
      : selected.length
        ? 'Karışık'
        : '';
  const active = copy ? 'Kopyala' : drag?.move ? 'Taşıma' : mode;
  useEffect(() => {
    report({ count: selected.length, size: label, mode: active });
  }, [report, selected.length, label, active]);
  useEffect(() => {
    setDrag(undefined);
    setCopy(false);
  }, [cancel]);
  function apply(action: Transform, delta?: Point2D) {
    if (!tools.ready || !selected.length) return;
    const result = transformSelection(
      stones,
      selected,
      shape,
      tools.settings,
      size,
      action,
      tools.serial(),
      delta,
      angle,
    );
    if (result.error) {
      setMessage(result.error);
      return;
    }
    tools.commit(result.edits);
    setIds(result.added.map((s) => s.id));
    setMessage(action === 'lock' ? 'Seçim kilitlendi.' : '');
    setCopy(false);
  }
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (!tools.ready || ignoreKey(e)) return;
      if (e.key === 'Escape') {
        if (!drag && !copy) setIds([]);
        setCopy(false);
        setDrag(undefined);
        setMessage('');
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setIds(stones.map((s) => s.id));
      } else if (selected.length && e.key === 'Delete') {
        e.preventDefault();
        apply('delete');
      } else if (selected.length && ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        const d = e.shiftKey ? 1 : 0.1;
        apply('move', {
          x: e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0,
          y: e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0,
        });
      }
    }
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  });
  function point(e: PointerEvent<SVGSVGElement>) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0 || !tools.ready) return;
    const start = point(e);
    setMessage('');
    if (copy && selected.length) {
      const c = center(selected);
      apply('copy', { x: start.x - c.x, y: start.y - c.y });
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const hit = lasso || mode === 'Çerçeve' ? undefined : stoneAt(stones, start);
    if (mode === 'Taşıma' && !hit && !selected.length) return;
    const extend = extendSelection || e.shiftKey || e.ctrlKey || e.metaKey;
    if (hit) {
      if (extend) {
        setIds(
          selectedIds.has(hit.id)
            ? selected.filter((s) => (hit.groupId ? s.groupId !== hit.groupId : s.id !== hit.id)).map((s) => s.id)
            : [...ids, hit.id],
        );
        return;
      }
      if (!selectedIds.has(hit.id)) setIds([hit.id]);
    }
    setDrag({
      start,
      end: start,
      screen: { x: e.clientX, y: e.clientY },
      move: !!hit || mode === 'Taşıma',
      extend,
      path: lasso && !hit ? [start] : undefined,
    });
  }
  // Selecting a stone can open another toolbar row and change the viewBox scale.
  // Use screen deltas so a click alone can never translate the selection.
  function dragPoint(e: PointerEvent<SVGSVGElement>, d: Drag) {
    if (!d.move) return point(e);
    return { x: d.start.x + (e.clientX - d.screen.x) / scale, y: d.start.y + (e.clientY - d.screen.y) / scale };
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    if (!drag || !e.isPrimary) return;
    const a = drag.start,
      b = dragPoint(e, drag);
    setDrag(undefined);
    if (drag.move) {
      if (Math.hypot(a.x - b.x, a.y - b.y) * scale > 3) apply('move', { x: b.x - a.x, y: b.y - a.y });
    } else {
      const polygon = drag.path && [...drag.path, b];
      const hits = stones.filter((s) =>
        polygon ? containsPoint(polygon, s) : (s.x - a.x) * (s.x - b.x) <= 0 && (s.y - a.y) * (s.y - b.y) <= 0,
      );
      setIds([...new Set([...(drag.extend ? ids : []), ...hits.map((s) => s.id)])]);
    }
  }
  const dx = drag?.move ? drag.end.x - drag.start.x : 0,
    dy = drag?.move ? drag.end.y - drag.start.y : 0;
  return (
    <div className="canvas-tools selection-tools">
      <div className="canvas-row">
        <div role="group" aria-label="Profesyonel seçim" className="flex flex-wrap gap-1">
          {(
            [
              ['Çerçeve', SquareDashed],
              ['Kement', Lasso],
              ['Taşıma', Move],
            ] as const
          ).map(([id, Icon]) => (
            <ToolButton
              key={id}
              icon={Icon}
              label={id}
              aria-pressed={mode === id}
              onClick={() => {
                setCopy(false);
                setMode(mode === id ? 'Seçim' : id);
              }}
            />
          ))}
          <ToolButton
            icon={Layers}
            label="Çoklu seçim"
            shortcut="Shift"
            aria-pressed={extendSelection}
            onClick={() => setExtendSelection(!extendSelection)}
          />
          <ToolButton
            icon={CheckCheck}
            label="Tümü"
            shortcut="Ctrl+A"
            onClick={() => {
              setIds(stones.map((s) => s.id));
              setCopy(false);
            }}
          />
          <ToolButton
            icon={X}
            label="Seçimi bırak"
            shortcut="Esc"
            onClick={() => {
              setIds([]);
              setCopy(false);
              setMessage('');
            }}
          />
          {selected.length > 0 && (
            <>
              <ToolButton
                icon={Group}
                label="Grupla"
                disabled={!tools.ready || selected.length < 2}
                onClick={() => apply('group')}
              />
              <ToolButton
                icon={Ungroup}
                label="Grubu çöz"
                disabled={!tools.ready || !groups.size}
                onClick={() => apply('ungroup')}
              />
              <ToolButton
                icon={locked ? Unlock : Lock}
                label={locked ? 'Kilidi aç' : 'Kilitle'}
                disabled={!tools.ready}
                onClick={() => apply(locked ? 'unlock' : 'lock')}
              />
            </>
          )}
        </div>
        {selected.length > 0 && (
          <fieldset disabled={!tools.ready} className="contents">
            {selected.length >= 2 && (
              <div role="group" aria-label="Hizalama" className="flex gap-1 border-l pl-1">
                {(
                  [
                    ['row', 'Satıra hizala', AlignVerticalJustifyCenter],
                    ['column', 'Sütuna hizala', AlignHorizontalJustifyCenter],
                    ['spaceX', 'Eşit yatay aralık', AlignHorizontalSpaceBetween],
                    ['spaceY', 'Eşit dikey aralık', AlignVerticalSpaceBetween],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <ToolButton
                    key={id}
                    icon={Icon}
                    label={label}
                    disabled={id.startsWith('space') && selected.length < 3}
                    onClick={() => apply(id)}
                  />
                ))}
              </div>
            )}
            <ToolButton
              icon={Copy}
              label="Kopyala"
              aria-pressed={copy}
              onClick={() => {
                setCopy(!copy);
                setMessage('');
              }}
            />
            <ToolButton icon={Trash2} label="Seçileni sil" shortcut="Delete" onClick={() => apply('delete')} />
            <ToolButton icon={FlipHorizontal} label="Yatay ayna" onClick={() => apply('mirrorX')} />
            <ToolButton icon={FlipVertical} label="Dikey ayna" onClick={() => apply('mirrorY')} />
            <input
              type="number"
              className="w-14 rounded border px-1"
              aria-label="Döndürme açısı"
              value={angle}
              onChange={(e) => setAngle(Number(e.target.value))}
            />
            <ToolButton icon={RotateCw} label="Döndür °" onClick={() => apply('rotate')} />
            <select
              aria-label="Seçime uygulanacak boy"
              value={size.id}
              onChange={(e) => setSizeId(e.target.value)}
            >
              {tools.catalog.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.ssCode} · {measure(s)}
                </option>
              ))}
            </select>
            <ToolButton icon={Scaling} label="Boyu uygula" onClick={() => apply('resize')} />
          </fieldset>
        )}
      </div>
      <div className="canvas-hint" aria-live="polite">
        {message ||
          (copy
            ? 'Kopyanın merkezini yerleştirmek için tıkla.'
            : lasso
              ? 'Taşların çevresini çiz.'
              : mode === 'Çerçeve'
                ? 'Seçmek için bir çerçeve çiz.'
                : mode === 'Taşıma'
                  ? 'Taşı veya seçimi sürükle.'
                  : selected.length
                    ? 'Sürükle veya yön tuşlarıyla 0,1 mm taşı. Shift ile 1 mm.'
                    : 'Taşa dokun, çerçeve çiz veya Shift ile seç.')}
      </div>
      {createPortal(
        <svg
          aria-label="Taş seçim alanı"
          viewBox={viewBox}
          className="absolute inset-0 h-full w-full touch-none"
          onPointerDown={down}
          onPointerUp={up}
          onPointerCancel={() => setDrag(undefined)}
          onPointerMove={(e) => {
            if (!drag || !e.isPrimary) return;
            const end = dragPoint(e, drag);
            const path = drag.path;
            if (path && Math.hypot(path.at(-1)!.x - end.x, path.at(-1)!.y - end.y) * scale < 2) return;
            setDrag({ ...drag, end, path: path ? [...path, end] : undefined });
          }}
        >
          {selected.length > 200 ? (() => {
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            for (let i = 0; i < selected.length; i++) {
              const s = selected[i];
              const r = s.stoneDiameter / 2;
              if (s.x - r < minX) minX = s.x - r;
              if (s.y - r < minY) minY = s.y - r;
              if (s.x + r > maxX) maxX = s.x + r;
              if (s.y + r > maxY) maxY = s.y + r;
            }
            return (
              <rect
                data-large-selection-bounds="true"
                x={minX + dx}
                y={minY + dy}
                width={Math.max(1, maxX - minX)}
                height={Math.max(1, maxY - minY)}
                stroke={locked ? '#c2410c' : '#0369a1'}
                strokeWidth={2 / scale}
                strokeDasharray={`${4 / scale} ${3 / scale}`}
                fill="#38bdf822"
              />
            );
          })() : selected.map((s) => (
            <g
              key={s.id}
              transform={`translate(${s.x + dx} ${s.y + dy})`}
              stroke={s.locked ? '#c2410c' : '#0369a1'}
              strokeWidth={2 / scale}
              fill="#38bdf844"
            >
              {s.form && s.form !== 'round' ? (
                <polygon
                  points={orientedProfile(s)
                    .points.map((p) => p.x + ',' + p.y)
                    .join(' ')}
                />
              ) : (
                <circle r={s.stoneDiameter / 2} />
              )}
            </g>
          ))}
          {drag?.path && (
            <polygon
              points={drag.path.map((p) => p.x + ',' + p.y).join(' ')}
              fill="#38bdf833"
              stroke="#0369a1"
              strokeWidth={1.5 / scale}
            />
          )}
          {drag && !drag.move && !drag.path && (
            <rect
              x={Math.min(drag.start.x, drag.end.x)}
              y={Math.min(drag.start.y, drag.end.y)}
              width={Math.abs(drag.start.x - drag.end.x)}
              height={Math.abs(drag.start.y - drag.end.y)}
              stroke="#0369a1"
              strokeWidth={1 / scale}
              fill="#38bdf833"
            />
          )}
        </svg>,
        stage,
      )}
    </div>
  );
});
