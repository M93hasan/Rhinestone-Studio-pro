import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { absoluteAxis, gradientBounds, validAxis, type Axis } from '../services/gradientAxis';
import type { ShapePreset } from '../types/studio';
import type { CanvasToolProps } from './CanvasTools';

export function GradientHandles({
  shape,
  tools,
  viewBox,
  scale,
  cancel,
}: {
  shape: ShapePreset;
  tools: CanvasToolProps;
  viewBox: string;
  scale: number;
  cancel: number;
}) {
  const { settings, update } = tools;
  const direction = settings.gradientDirection ?? 'right';
  const vertical = direction === 'down' || direction === 'up';
  const first = vertical ? { x: 0.5, y: 0 } : { x: 0, y: 0.5 };
  const last = vertical ? { x: 0.5, y: 1 } : { x: 1, y: 0.5 };
  const reverse = direction === 'left' || direction === 'up';
  const [draft, setDraft] = useState<Axis>();
  const drag = useRef<{ fixed: Axis; handle: keyof Axis } | null>(null);
  useEffect(() => {
    drag.current = null;
    setDraft(undefined);
  }, [cancel]);
  const axis =
    draft ?? settings.gradientAxis ?? (reverse ? { start: last, end: first } : { start: first, end: last });
  const { start, end } = absoluteAxis(shape, axis);
  const bounds = gradientBounds(shape);
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    const clip = (v: number) => Math.min(1, Math.max(0, v));
    return { x: clip((p.x - bounds.x) / bounds.w), y: clip((p.y - bounds.y) / bounds.h) };
  };
  function down(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const handle = (e.target as Element).getAttribute('data-handle');
    const p = point(e);
    drag.current =
      handle === 'start' || handle === 'end'
        ? { fixed: axis, handle }
        : { fixed: { start: p, end: p }, handle: 'end' };
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (!drag.current || !e.isPrimary) return;
    const { fixed, handle } = drag.current;
    const next = { ...fixed, [handle]: point(e) };
    if (e.type === 'pointerup') {
      drag.current = null;
      setDraft(undefined);
      if (
        validAxis(next) &&
        Math.hypot((next.start.x - next.end.x) * bounds.w, (next.start.y - next.end.y) * bounds.h) * scale > 8
      )
        update({ gradientAxis: next });
    } else setDraft(next);
  }
  const line = { x1: start.x, y1: start.y, x2: end.x, y2: end.y };
  return (
    <svg
      aria-label="Yoğunluk geçiş çizgisi"
      className="absolute inset-0 h-full w-full touch-none"
      viewBox={viewBox}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={move}
      onPointerCancel={() => {
        drag.current = null;
        setDraft(undefined);
      }}
    >
      <line {...line} stroke="white" strokeWidth={5 / scale} />
      <line {...line} stroke="#92400e" strokeWidth={2 / scale} />
      {(
        [
          ['start', start, settings.startDensity ?? 100],
          ['end', end, settings.endDensity ?? 20],
        ] as const
      ).map(([key, p, value]) => (
        <g key={key} transform={`translate(${p.x} ${p.y}) scale(${1 / scale})`}>
          <circle r="9" fill={key === 'start' ? '#92400e' : 'white'} stroke="#92400e" strokeWidth="2" />
          <circle r="6" stroke="white" fill="none" />
          <rect x="-22" y="-36" width="44" height="21" rx="5" fill="#292524" />
          <text y="-21" textAnchor="middle" fontSize="12" fill="white">
            %{value}
          </text>
          <circle data-handle={key} r="16" fill="transparent" />
        </g>
      ))}
    </svg>
  );
}
