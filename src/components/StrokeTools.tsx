import { useState, useEffect, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { brushStroke } from '../services/brush';
import type { PlacedStone, Point2D, ShapePreset } from '../types/studio';
import type { CanvasToolProps } from './CanvasTools';

const modes = { dense: 'Sıklaştır', thin: 'Seyrelt', scatter: 'Dağıt' };
const colors = { dense: '#047857', thin: '#be123c', scatter: '#7c3aed' };
const mm = (n: number) =>
  n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' mm';

export function StrokeTools({
  stage,
  tools,
  viewBox,
  shape,
  stones,
  scale,
  cancel,
  cursor,
}: {
  stage: HTMLElement;
  tools: CanvasToolProps;
  viewBox: string;
  shape: ShapePreset;
  stones: PlacedStone[];
  scale: number;
  cancel: number;
  cursor?: Point2D;
}) {
  const [mode, setMode] = useState<keyof typeof modes>('dense');
  const [radius, setRadius] = useState(6);
  const [strength, setStrength] = useState(65);
  const [path, setPath] = useState<Point2D[]>([]);
  useEffect(() => {
    setPath([]);
    setMessage('');
  }, [cancel]);
  const [message, setMessage] = useState('');
  const ruler = tools.tool === 'measure';
  const end = path.at(-1);
  const dx = end ? end.x - path[0].x : 0,
    dy = end ? end.y - path[0].y : 0;
  const color = colors[mode];
  function point(e: PointerEvent<SVGSVGElement>) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  }
  function start(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0 || (!ruler && !tools.ready)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = point(e);
    setPath([p]);
    setMessage('');
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary) return;
    const p = point(e);

    if (!end || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    if (ruler) setPath([path[0], p]);
    else if (Math.hypot(end.x - p.x, end.y - p.y) * scale > 1.5) setPath([...path, p]);
  }
  function finish(e: PointerEvent<SVGSVGElement>) {
    if (!end || !e.isPrimary || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const p = point(e);
    if (ruler) {
      setPath([path[0], p]);
      return;
    }
    setPath([]);
    if (!tools.ready) return;
    const edits = brushStroke({
      mode,
      path: [...path, p],
      radius,
      strength,
      stones,
      shape,
      settings: tools.settings,
      size: tools.size,
      serial: tools.serial(),
    });
    if (!edits.length)
      return setMessage(
        mode === 'dense'
          ? 'Taş sığmadı. Daha küçük bir boy dene.'
          : 'Bu alanda değiştirilebilecek taş bulunamadı.',
      );
    tools.commit(edits);
    const count = mode === 'scatter' ? edits.filter((e) => e.kind === 'add').length : edits.length;
    setMessage(count + ' taş ' + { dense: 'eklendi.', thin: 'kaldırıldı.', scatter: 'taşındı.' }[mode]);
  }
  return (
    <div className="canvas-tools">
      {ruler ? (
        <div className="canvas-row">
          <strong>{end ? 'Mesafe ' + mm(Math.hypot(dx, dy)) : 'Ölçmek için iki nokta arasında sürükle.'}</strong>
          {end && (
            <>
              <span>
                Yatay {mm(Math.abs(dx))} · Dikey {mm(Math.abs(dy))}
              </span>
              <button onClick={() => setPath([])}>Ölçümü temizle</button>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="canvas-row">
            {(Object.keys(modes) as (keyof typeof modes)[]).map((id) => (
              <button
                key={id}
                aria-pressed={id === mode}
                onClick={() => {
                  setMode(id);
                  setMessage('');
                }}
              >
                {modes[id]}
              </button>
            ))}
            <label>
              Yarıçap{' '}
              <input
                type="range"
                min="1"
                max="40"
                step=".5"
                value={radius}
                onChange={(e) => setRadius(+e.target.value)}
                className="w-24 align-middle"
              />{' '}
              {radius} mm
            </label>
            <label>
              Etki{' '}
              <input
                type="range"
                min="1"
                max="100"
                value={strength}
                onChange={(e) => setStrength(+e.target.value)}
                className="w-24 align-middle"
              />{' '}
              %{strength}
            </label>
          </div>
          <div className="canvas-hint" role="note" aria-live="polite">
            {!tools.ready
              ? 'Hesaplama tamamlanıyor…'
              : message ||
                {
                  dense: tools.size.ssCode + ' eklemek için boşlukların üstünde gezdir.',
                  thin: 'Taşları azaltmak için sürükle.',
                  scatter: 'Adedi koruyarak taşların yerini değiştir.',
                }[mode]}{' '}
            Kilitli taşlar, gruplar ve kontur korunur.
          </div>
        </>
      )}
      {createPortal(
        <svg
          viewBox={viewBox}
          aria-label={ruler ? 'Cetvel' : 'Fırça alanı'}
          className="absolute inset-0 h-full w-full touch-none"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={() => {
            setPath([]);
          }}
        >
          {ruler && end && (
            <g stroke="#075985" strokeWidth={2 / scale}>
              <line x1={path[0].x} y1={path[0].y} x2={end.x} y2={end.y} />
              {[path[0], end].map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={4 / scale} fill="white" />
              ))}
            </g>
          )}
          {!ruler && (
            <>
              {end && (
                <polyline
                  points={path.map((p) => p.x + ',' + p.y).join(' ')}
                  fill="none"
                  stroke={color}
                  strokeOpacity=".18"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2 * radius}
                />
              )}
              {cursor && (
                <circle
                  cx={cursor.x}
                  cy={cursor.y}
                  r={radius}
                  fill="none"
                  stroke="white"
                  strokeWidth={3 / scale}
                />
              )}
              {cursor && (
                <circle
                  cx={cursor.x}
                  cy={cursor.y}
                  r={radius}
                  fill={color}
                  fillOpacity=".1"
                  stroke={color}
                  strokeWidth={1.5 / scale}
                />
              )}
            </>
          )}
        </svg>,
        stage,
      )}
    </div>
  );
}
