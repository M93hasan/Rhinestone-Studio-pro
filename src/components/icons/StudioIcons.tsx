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
  if (['wave-rows','zigzag-rows','mosaic','multi-line','stepped-rings','regional'].includes(mode)) {
    const points: Record<string, number[][]> = {
      'wave-rows': [[6,14],[12,10],[18,14],[24,18],[30,14],[6,26],[12,22],[18,26],[24,30],[30,26]],
      'zigzag-rows': [[6,17],[12,10],[18,17],[24,10],[30,17],[6,29],[12,22],[18,29],[24,22],[30,29]],
      'mosaic': [[8,8],[18,8],[28,8],[8,18],[18,18],[28,18],[8,28],[18,28],[28,28]],
      'multi-line': [[7,11],[16,8],[25,11],[33,17],[7,20],[16,17],[25,20],[33,26],[7,29],[16,26],[25,29]],
      'stepped-rings': [[20,20],[20,9],[31,20],[20,31],[9,20],[12,12],[28,12],[28,28],[12,28]],
      'regional': [[7,8],[15,8],[7,17],[15,17],[7,26],[15,26],[24,9],[31,13],[25,19],[31,25],[23,29]],
    };
    return <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
      <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity=".22" />
      {mode === 'regional' && <path d="M20 5 V35" stroke="currentColor" strokeOpacity=".4" strokeDasharray="2 2" />}
      {points[mode].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={mode==='mosaic' && i%2===0 ? 3.3 : mode==='stepped-rings' && i===0 ? 4 : 2.1} fill="currentColor" fillOpacity={i%2===0?.9:.55} />)}
    </svg>;
  }
  if (mode === 'line') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        <path d="M5 28 Q14 8 21 20 T35 11" stroke="currentColor" strokeOpacity=".45" strokeWidth="1.5" />
        {[['8','23'],['13','16'],['19','16'],['25','22'],['32','17']].map(([x,y]) =>
          <circle key={x} cx={x} cy={y} r="2.4" fill="currentColor" />)}
      </svg>
    );
  }
  if (mode === 'double-line') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        <path d="M7 31 L20 12 L33 27" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="2 2" />
        {[[8,22],[14,13],[20,7],[26,13],[32,20]].map(([cx,cy]) => (
          <circle key={`a-${cx}`} cx={cx} cy={cy} r="2" fill="currentColor" fillOpacity="0.9" />
        ))}
        {[[12,31],[17,24],[20,19],[23,24],[28,31]].map(([cx,cy]) => (
          <circle key={`b-${cx}-${cy}`} cx={cx} cy={cy} r="2" fill="currentColor" fillOpacity="0.65" />
        ))}
      </svg>
    );
  }
  if (mode === 'natural-mixed') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        <circle cx="13" cy="14" r="4.6" fill="currentColor" fillOpacity="0.9" />
        <circle cx="24.5" cy="12.5" r="3.2" fill="currentColor" fillOpacity="0.7" />
        <circle cx="26.5" cy="24.5" r="4.8" fill="currentColor" fillOpacity="0.9" />
        <circle cx="12.5" cy="26.5" r="3" fill="currentColor" fillOpacity="0.7" />
        <circle cx="18.8" cy="20.2" r="2" fill="currentColor" fillOpacity="0.55" />
        <circle cx="31.2" cy="17.2" r="1.7" fill="currentColor" fillOpacity="0.5" />
        <circle cx="19" cy="10.2" r="1.6" fill="currentColor" fillOpacity="0.5" />
      </svg>
    );
  }
  if (mode === 'natural-sparse') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        <circle cx="11.5" cy="13" r="3.3" fill="currentColor" fillOpacity="0.85" />
        <circle cx="28" cy="12.5" r="2.2" fill="currentColor" fillOpacity="0.65" />
        <circle cx="20.5" cy="22" r="2.8" fill="currentColor" fillOpacity="0.75" />
        <circle cx="11.5" cy="29.5" r="2" fill="currentColor" fillOpacity="0.6" />
        <circle cx="29" cy="28.5" r="3.3" fill="currentColor" fillOpacity="0.85" />
      </svg>
    );
  }
  if (mode === 'free-mix') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        <circle cx="10.5" cy="11.5" r="2.1" fill="currentColor" fillOpacity="0.65" />
        <circle cx="21" cy="12.5" r="3.8" fill="currentColor" fillOpacity="0.88" />
        <circle cx="30.5" cy="11" r="2.4" fill="currentColor" fillOpacity="0.72" />
        <circle cx="13" cy="23" r="3.6" fill="currentColor" fillOpacity="0.88" />
        <circle cx="23.5" cy="24" r="1.9" fill="currentColor" fillOpacity="0.58" />
        <circle cx="30" cy="27.5" r="3.2" fill="currentColor" fillOpacity="0.8" />
        <circle cx="16.5" cy="31" r="2" fill="currentColor" fillOpacity="0.62" />
      </svg>
    );
  }
  if (mode === 'density-gradient') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        {[10,16,22,28].map((cy) => <circle key={`c1-${cy}`} cx="9" cy={cy} r="2.1" fill="currentColor" fillOpacity="0.9" />)}
        {[13,19,25,30].map((cy) => <circle key={`c2-${cy}`} cx="14.5" cy={cy} r="2.1" fill="currentColor" fillOpacity="0.8" />)}
        {[12,21,29].map((cy) => <circle key={`c3-${cy}`} cx="21.5" cy={cy} r="2.1" fill="currentColor" fillOpacity="0.68" />)}
        {[15,27].map((cy) => <circle key={`c4-${cy}`} cx="29.5" cy={cy} r="2.1" fill="currentColor" fillOpacity="0.5" />)}
      </svg>
    );
  }
  if (mode === 'size-gradient') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        <circle cx="10.5" cy="14" r="4.2" fill="currentColor" fillOpacity="0.9" />
        <circle cx="10.5" cy="26" r="4.2" fill="currentColor" fillOpacity="0.9" />
        <circle cx="21" cy="13.5" r="2.9" fill="currentColor" fillOpacity="0.75" />
        <circle cx="21" cy="21" r="2.9" fill="currentColor" fillOpacity="0.75" />
        <circle cx="21" cy="28.5" r="2.9" fill="currentColor" fillOpacity="0.75" />
        <circle cx="30" cy="11.5" r="1.8" fill="currentColor" fillOpacity="0.58" />
        <circle cx="30" cy="17.5" r="1.8" fill="currentColor" fillOpacity="0.58" />
        <circle cx="30" cy="23.5" r="1.8" fill="currentColor" fillOpacity="0.58" />
        <circle cx="30" cy="29.5" r="1.8" fill="currentColor" fillOpacity="0.58" />
      </svg>
    );
  }
  if (mode === 'diagonal-rows') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        {[[10,20],[15,15],[20,10],[12,28],[17,23],[22,18],[27,13],[20,30],[25,25],[30,20]].map(([cx,cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r="2.2" fill="currentColor" fillOpacity="0.85" />
        ))}
      </svg>
    );
  }
  if (mode === 'border-fill') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        {[[9,9],[16,9],[24,9],[31,9],[31,16],[31,24],[31,31],[24,31],[16,31],[9,31],[9,24],[9,16]].map(([cx,cy], idx) => (
          <circle key={`b-${idx}`} cx={cx} cy={cy} r="2.1" fill="currentColor" fillOpacity="0.92" />
        ))}
        {[[16.5,16.5],[23.5,16.5],[20,20.5],[16.5,24],[23.5,24]].map(([cx,cy], idx) => (
          <circle key={`f-${idx}`} cx={cx} cy={cy} r="1.8" fill="currentColor" fillOpacity="0.48" />
        ))}
      </svg>
    );
  }
  if (mode === 'circular') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        <circle cx="20" cy="20" r="2.2" fill="currentColor" />
        {[0,1,2,3,4,5].map((i) => {
          const a = (i * Math.PI) / 3;
          return <circle key={`r1-${i}`} cx={20 + 6.5 * Math.cos(a)} cy={20 + 6.5 * Math.sin(a)} r="1.9" fill="currentColor" fillOpacity="0.82" />;
        })}
        {[0,1,2,3,4,5,6,7,8,9].map((i) => {
          const a = (i * Math.PI) / 5;
          return <circle key={`r2-${i}`} cx={20 + 12.2 * Math.cos(a)} cy={20 + 12.2 * Math.sin(a)} r="1.8" fill="currentColor" fillOpacity="0.62" />;
        })}
      </svg>
    );
  }
  if (mode === 'spiral') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        <path
          d="M20 20c0-2 2.2-2.2 3-1 1.4 2-.5 4.8-3 4.8-3.8 0-6.2-3.6-5.2-7.2 1.2-4.6 6.4-6.8 10.6-5 5.2 2.2 7.2 8.8 4.4 13.6"
          stroke="currentColor"
          strokeOpacity="0.4"
          strokeWidth="1.2"
        />
        {[[20,20],[23,19],[21,23.5],[15.5,22],[15.5,15.5],[21.5,12.5],[28,15.5],[29.5,23],[25,29]].map(([cx,cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r="1.9" fill="currentColor" fillOpacity="0.88" />
        ))}
      </svg>
    );
  }
  if (mode === 'radial-outward') {
    return (
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
        <rect x="2" y="2" width="36" height="36" rx="8" stroke="currentColor" strokeOpacity="0.22" />
        <circle cx="20" cy="20" r="2.4" fill="currentColor" />
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i * Math.PI) / 3;
          return (
            <g key={i}>
              <line x1="20" y1="20" x2={20 + 12.5 * Math.cos(a)} y2={20 + 12.5 * Math.sin(a)} stroke="currentColor" strokeOpacity="0.3" strokeWidth="1" />
              <circle cx={20 + 6.5 * Math.cos(a)} cy={20 + 6.5 * Math.sin(a)} r="1.9" fill="currentColor" fillOpacity="0.85" />
              <circle cx={20 + 12.2 * Math.cos(a)} cy={20 + 12.2 * Math.sin(a)} r="1.5" fill="currentColor" fillOpacity="0.55" />
            </g>
          );
        })}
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



