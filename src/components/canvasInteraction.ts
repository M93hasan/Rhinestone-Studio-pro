import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Point2D } from '../types/studio';
import type { EditTool } from '../services/manualPlacement';
import { computeViewportTransform } from '../services/crystalRenderer';

export const names: Record<EditTool, string> = {
  pan: 'Kaydırma',
  select: 'Seçim',
  add: 'Taş ekle',
  erase: 'Silgi',
  brush: 'Fırça',
  measure: 'Ölçüm',
  gradient: 'Yoğunluk geçişi',
};
export function ignoreKey(e: KeyboardEvent) {
  return (
    e.defaultPrevented ||
    e.isComposing ||
    e.altKey ||
    document.querySelector('[role="dialog"],dialog[open]') ||
    (e.target instanceof Element &&
      e.target.closest('input,select,textarea,[contenteditable],[role="textbox"],[role="spinbutton"]'))
  );
}

function icon(path: string, x: number, y: number, fallback: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${path}" stroke="white" stroke-width="4"/><path d="${path}" stroke="#111827" stroke-width="2"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${fallback}`;
}
const cross = icon('M14 2V11M14 17V26M2 14H11M17 14H26M14 14h0', 14, 14, 'crosshair');
export const cursors = {
  select: icon('M3 3L10 24L13 14L23 11Z', 3, 3, 'default'),
  add: cross,
  measure: cross,
  brush: cross,
  pan: 'grab',
  erase: icon('M3 17L16 4L24 12L12 24H10ZM9 11L17 19M12 24H25', 7, 21, 'crosshair'),
  lasso: icon('M6 18C-4 3 23 -3 24 10C25 21 4 22 4 17C4 13 12 15 9 22L6 25', 6, 18, 'crosshair'),
  gradient: icon('M4 24L23 5M13 5H23V15M2 20L8 26', 4, 24, 'crosshair'),
};
export function anchoredPan(pan: Point2D, offset: Point2D, scale: number, zoom: number, next: number) {
  const k = (zoom / next - 1) / scale;
  return { x: pan.x + offset.x * k, y: pan.y + offset.y * k };
}

// Native capture also reaches SVG layers mounted through React portals.
export function useCanvasInteraction(
  ref: RefObject<HTMLDivElement | null>,
  box: { vx: number; vy: number; vw: number; vh: number },
  tool: EditTool,
  zoom: number,
  pan: Point2D,
  setZoom: (v: number) => void,
  setPan: (p: Point2D) => void,
  edit?: (p: Point2D) => void,
) {
  const [mouse, setMouse] = useState<Point2D>();
  const [space, setSpace] = useState(false);
  const [moving, setMoving] = useState(false);
  const [cancel, setCancel] = useState(0);
  const [menu, setMenu] = useState<{ point: Point2D; x: number; y: number }>();
  const press = useRef<
    | {
        id: number;
        start: Point2D;
        origin: Point2D;
        scale: number;
        pan: boolean;
        tool: EditTool;
        discard: boolean;
      }
    | undefined
  >(undefined);
  const over = useRef(false);
  const latest = useRef({ box, tool, zoom, pan, setZoom, setPan, edit, space });
  useLayoutEffect(() => {
    latest.current = { box, tool, zoom, pan, setZoom, setPan, edit, space };
    over.current = !!mouse;
  });
  const size = mouse ? ref.current?.getBoundingClientRect() : undefined;
  function world(p: Point2D, r: DOMRect, view: typeof box) {
    const t = computeViewportTransform(view, r.width, r.height);
    return { x: t.vx + (p.x - r.left - t.offsetX) / t.scale, y: t.vy + (p.y - r.top - t.offsetY) / t.scale };
  }
  const point = mouse && size && !moving && !menu && !space ? world(mouse, size, box) : undefined;
  useLayoutEffect(() => {
    const stage = ref.current!;
    function reset() {
      const d = press.current;
      if (d) {
        const owner = [stage, ...stage.querySelectorAll('svg')].find((node) => node.hasPointerCapture(d.id));
        owner?.releasePointerCapture(d.id);
      }
      press.current = undefined;
      setMoving(false);
      setMouse(undefined);
      setMenu(undefined);
      setCancel((v) => v + 1);
    }
    function lost(e: PointerEvent) {
      if (press.current?.id === e.pointerId) reset();
    }
    function blur() {
      reset();
      setSpace(false);
    }
    function key(e: KeyboardEvent) {
      if (e.type === 'keyup') {
        if (e.code === 'Space') setSpace(false);
        return;
      }
      if (ignoreKey(e)) return;
      if (e.key === 'Escape') {
        if (press.current?.pan) latest.current.setPan(press.current.origin);
        blur();
      }
      if (
        e.code === 'Space' &&
        !e.ctrlKey &&
        !e.metaKey &&
        (over.current || !(e.target instanceof Element && e.target.closest('button,a')))
      ) {
        e.preventDefault();
        if (!press.current) setSpace(true);
      }
    }
    function wheel(e: WheelEvent) {
      e.preventDefault();
      if (press.current || !e.deltaY) return;
      const { box, zoom, pan, setPan, setZoom } = latest.current;
      const r = stage.getBoundingClientRect();
      const next = Math.min(6, Math.max(0.4, zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      const offset = { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
      setPan(anchoredPan(pan, offset, computeViewportTransform(box, r.width, r.height).scale, zoom, next));
      setZoom(next);
      setMenu(undefined);
      setMouse({ x: e.clientX, y: e.clientY });
    }
    function pointer(e: PointerEvent) {
      if (!e.isPrimary) return;
      const { box, pan, setPan, edit, tool, space } = latest.current;
      const pos = { x: e.clientX, y: e.clientY };
      const r = stage.getBoundingClientRect();
      const inside = pos.x >= r.left && pos.x < r.right && pos.y >= r.top && pos.y < r.bottom;
      const d = press.current;
      if (e.type === 'pointerdown') {
        if (d || (e.button !== 0 && e.button !== 1)) return;
        const navigate = e.button === 1 || space || tool === 'pan';
        press.current = {
          id: e.pointerId,
          start: pos,
          origin: pan,
          scale: computeViewportTransform(box, r.width, r.height).scale,
          pan: navigate,
          tool,
          discard: false,
        };
        if (navigate || tool === 'add' || tool === 'erase') {
          e.preventDefault();
          e.stopPropagation();
          stage.setPointerCapture(e.pointerId);
          setMoving(navigate);
        }
        setMouse(pos);
        return;
      }
      setMouse(inside && !(e.type === 'pointerup' && e.pointerType === 'touch') ? pos : undefined);
      if (!d || d.id !== e.pointerId) return;
      const dx = pos.x - d.start.x,
        dy = pos.y - d.start.y;
      if (d.pan) {
        e.stopPropagation();
        setPan({ x: d.origin.x + dx / d.scale, y: d.origin.y + dy / d.scale });
      } else if (!inside) {
        e.stopPropagation();
        reset();
        return;
      }
      if (Math.hypot(dx, dy) > 5) d.discard = true;
      if (e.type === 'pointerup') {
        press.current = undefined;
        setMoving(false);
        if (!d.pan && !d.discard && tool === d.tool && (tool === 'add' || tool === 'erase'))
          edit?.(world(pos, r, box));
      }
    }
    function leave() {
      setMouse(undefined);
      if (press.current && !press.current.pan) reset();
    }
    function context(e: MouseEvent) {
      e.preventDefault();
      reset();
      const r = stage.getBoundingClientRect();
      setMenu({
        point: world({ x: e.clientX, y: e.clientY }, r, latest.current.box),
        x: Math.max(0, Math.min(e.clientX - r.left, r.width - 190)),
        y: Math.max(0, Math.min(e.clientY - r.top, r.height - 190)),
      });
    }
    function close(e: Event) {
      if (!(e.target instanceof Element && e.target.closest('[data-canvas-menu]'))) setMenu(undefined);
    }
    const events = ['pointerdown', 'pointermove', 'pointerup'] as const;
    for (const name of events) stage.addEventListener(name, pointer, true);
    stage.addEventListener('lostpointercapture', lost, true);
    stage.addEventListener('pointercancel', reset, true);
    stage.addEventListener('pointerleave', leave);
    stage.addEventListener('contextmenu', context);
    stage.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('blur', blur);
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    return () => {
      for (const name of events) stage.removeEventListener(name, pointer, true);
      stage.removeEventListener('lostpointercapture', lost, true);
      stage.removeEventListener('pointercancel', reset, true);
      stage.removeEventListener('pointerleave', leave);
      stage.removeEventListener('contextmenu', context);
      stage.removeEventListener('wheel', wheel);
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('blur', blur);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
    };
  }, [ref]);
  return { point, moving, space, cancel, menu, close: () => setMenu(undefined) };
}
