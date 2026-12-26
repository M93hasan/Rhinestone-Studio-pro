import type { LayoutModeId, PreviewDisplayMode, ShapePreset } from '../../types/studio';

export function BrandGemIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
    >
      <path
        d="M7.5 3.5h9l4 5.5-8.5 11.5L3.5 9l4-5.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M3.5 9h17M7.5 3.5 9.5 9l2.5 11.5M16.5 3.5 14.5 9 12 20.5"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LayoutPatternIcon({
  mode,
  className = 'w-9 h-9',
}: {
  mode: LayoutModeId;
  className?: string;
}) {
  if (mode === 'line') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <path d="M4 29 Q14 6 22 19 T36 10" stroke="currentColor" strokeOpacity=".45" strokeWidth="1.5" />
        {[['7','24'],['12','16'],['19','16'],['25','22'],['32','18']].map(([x,y]) =>
          <circle key={x} cx={x} cy={y} r="2.5" fill="currentColor" />)}
      </svg>
    );
  }
  if (mode === 'natural-mixed') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        <circle cx="13" cy="14" r="5" fill="currentColor" fillOpacity="0.88" />
        <circle cx="25" cy="13" r="3.4" fill="currentColor" fillOpacity="0.65" />
        <circle cx="26.5" cy="24.5" r="5.2" fill="currentColor" fillOpacity="0.88" />
        <circle cx="12.5" cy="26.5" r="3.1" fill="currentColor" fillOpacity="0.65" />
        <circle cx="18.8" cy="20.2" r="2.1" fill="currentColor" fillOpacity="0.5" />
        <circle cx="31.2" cy="17.2" r="1.8" fill="currentColor" fillOpacity="0.45" />
      </svg>
    );
  }

  if (mode === 'grid') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        {[11, 20, 29].map((cy) =>
          [11, 20, 29].map((cx) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.6" fill="currentColor" fillOpacity="0.8" />
          )),
        )}
      </svg>
    );
  }

  if (mode === 'honeycomb') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        <circle cx="11" cy="12" r="2.6" fill="currentColor" fillOpacity="0.8" />
        <circle cx="20" cy="12" r="2.6" fill="currentColor" fillOpacity="0.8" />
        <circle cx="29" cy="12" r="2.6" fill="currentColor" fillOpacity="0.8" />
        <circle cx="15.5" cy="20" r="2.6" fill="currentColor" fillOpacity="0.8" />
        <circle cx="24.5" cy="20" r="2.6" fill="currentColor" fillOpacity="0.8" />
        <circle cx="11" cy="28" r="2.6" fill="currentColor" fillOpacity="0.8" />
        <circle cx="20" cy="28" r="2.6" fill="currentColor" fillOpacity="0.8" />
        <circle cx="29" cy="28" r="2.6" fill="currentColor" fillOpacity="0.8" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
      <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
      <rect x="9" y="9" width="22" height="22" rx="5" stroke="currentColor" strokeOpacity="0.35" strokeDasharray="2 2" />
      <circle cx="11" cy="11" r="2.1" fill="currentColor" fillOpacity="0.85" />
      <circle cx="20" cy="9.5" r="2.1" fill="currentColor" fillOpacity="0.85" />
      <circle cx="29" cy="11" r="2.1" fill="currentColor" fillOpacity="0.85" />
      <circle cx="30.5" cy="20" r="2.1" fill="currentColor" fillOpacity="0.85" />
      <circle cx="29" cy="29" r="2.1" fill="currentColor" fillOpacity="0.85" />
      <circle cx="20" cy="30.5" r="2.1" fill="currentColor" fillOpacity="0.85" />
      <circle cx="11" cy="29" r="2.1" fill="currentColor" fillOpacity="0.85" />
      <circle cx="9.5" cy="20" r="2.1" fill="currentColor" fillOpacity="0.85" />
    </svg>
  );
}

export function DisplayModeIcon({
  mode,
  className = 'w-4 h-4',
}: {
  mode: PreviewDisplayMode;
  className?: string;
}) {
  if (mode === 'stones') {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={className}>
        <circle cx="10" cy="10" r="6.5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.5" />
        <polygon points="10,5.5 13.5,8.2 12.2,13 7.8,13 6.5,8.2" stroke="currentColor" strokeWidth="1.1" />
      </svg>
    );
  }
  if (mode === 'holes') {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={className}>
        <circle
          cx="10"
          cy="10"
          r="6.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeDasharray="3 2"
        />
        <circle cx="10" cy="10" r="1.4" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={className}>
      <circle cx="10" cy="10" r="7.2" stroke="currentColor" strokeWidth="1.3" strokeDasharray="2.5 2" />
      <circle cx="10" cy="10" r="4.5" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function ShapeThumbnail({
  shape,
  className = 'w-8 h-8',
}: {
  shape: ShapePreset;
  className?: string;
}) {
  const allPts = [
    ...shape.outer,
    ...(shape.extraComponents ?? []).flatMap((c) => c.outer),
    ...(shape.detailContours ?? []).flatMap((d) => d.points),
    ...(shape.openPaths ?? []).flatMap((p) => p.points),
  ];
  const xs = allPts.map((p) => p.x);
  const ys = allPts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const span = Math.max(1, maxX - minX, maxY - minY);
  const pad = span * 0.12;

  const toPath = (ring: { x: number; y: number }[], open = false) =>
    ring.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ') + (open ? '' : ' Z');

  const d = [
    toPath(shape.outer, shape.isOpen),
    ...shape.holes.map((hole) => toPath(hole)),
    ...(shape.extraComponents ?? []).flatMap((c) => [toPath(c.outer), ...c.holes.map((hole) => toPath(hole))]),
  ].join(' ');

  const detailD = [
    ...(shape.detailContours ?? []).map((detail) => toPath(detail.points)),
    ...(shape.openPaths ?? []).map((openPath) => toPath(openPath.points, true)),
  ].join(' ');

  const strokeWidth = Math.max(1.2, span * 0.035);

  return (
    <svg
      aria-hidden="true"
      viewBox={`${minX - pad} ${minY - pad} ${Math.max(1, maxX - minX) + pad * 2} ${Math.max(1, maxY - minY) + pad * 2}`}
      className={className}
    >
      <path
        d={d}
        fill={shape.isOpen ? 'none' : 'currentColor'}
        fillOpacity="0.14"
        fillRule="evenodd"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      {detailD && (
        <path
          d={detailD}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.65"
          strokeWidth={strokeWidth * 0.75}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}


