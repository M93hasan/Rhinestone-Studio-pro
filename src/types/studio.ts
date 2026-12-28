/**
 * Yerleşim motoru ve arayüz arasındaki deneysel tipler.
 */

export interface Point2D {
  x: number;
  y: number;
}
export interface ShapeComponent {
  outer: Point2D[];
  holes: Point2D[][];
  layer?: string;
  colorNumber?: number;
}

export interface ShapeDetailContour {
  points: Point2D[];
  layer?: string;
  colorNumber?: number;
  strokeHex?: string;
}

export interface ShapeOpenPath {
  points: Point2D[];
  layer?: string;
  colorNumber?: number;
  strokeHex?: string;
}

export type ShapeAuxMark =
  | { kind: 'point'; point: Point2D; layer?: string; colorNumber?: number }
  | {
      kind: 'text' | 'mtext';
      point: Point2D;
      text: string;
      heightMm: number;
      rotationDeg: number;
      layer?: string;
      colorNumber?: number;
    };

export interface ShapePreset {
  id: string;
  name: string;
  description: string;
  sourceFormat?: 'preset' | 'svg' | 'dxf';
  hasHoles: boolean;
  importWarning?: string;
  importWarnings?: string[];
  importIssues?: string[];
  layers?: string[];
  unitlessDxf?: boolean;
  isOpen?: boolean;
  /** Dış sınır noktaları (mm) */
  outer: Point2D[];
  /** İç boşluk halkaları (mm) */
  holes: Point2D[][];
  extraComponents?: ShapeComponent[];
  /** Ek detay konturları (DXF/SVG iç içe veya üst üste detay çizgileri) */
  detailContours?: ShapeDetailContour[];
  /** Açık çizgi ve işaret yolları (LINE, ARC, POLYLINE, SPLINE vb.) */
  openPaths?: ShapeOpenPath[];
  /** Yardımcı CAD işaretleri (POINT, TEXT, MTEXT) */
  auxMarks?: ShapeAuxMark[];
  widthMm: number;
  heightMm: number;
}

export interface StoneSizeSpec {
  id: string;
  ssCode: string;
  label: string;
  /** Gerçek taş çapı (mm) */
  stoneDiameter: number;
  /** Lazer kesim / şablon delik çapı (mm) */
  holeDiameter: number;
  /** Önizlemede taşı ayırt etmek için sade vurgu rengi */
  colorHex: string;
}

export type LayoutModeId = 'natural-mixed' | 'grid' | 'honeycomb' | 'contour' | 'line';

export interface LayoutModeOption {
  id: LayoutModeId;
  name: string;
  description: string;
  available: boolean;
  badgeText: string;
}

/** PR #1 ile uyumlu geçici mesafe esası; nihai varsayılan kullanıcı kararına açıktır. */
export type GapBasis = 'stone' | 'hole';

export type PreviewDisplayMode = 'stones' | 'holes' | 'both';

export interface PlacementSettings {
  shapeId: string;
  selectedSizeIds: string[];
  layoutMode: LayoutModeId;
  lineSizeId?: string;
  /** Taşlar arası minimum boşluk (mm) */
  gap: number;
  /** Şekil sınırından minimum içeride kalma payı (mm) */
  edgeGap: number;
  /** Hesaplamada baz alınan çap: taş veya delik */
  gapBasis: GapBasis;
  /** Örnekleme ızgara adımı (mm) — prototip parametresi */
  step: number;
  /** Rastgelelik / varyasyon tohumu */
  seed: number;
  /** Üretilen yerleşimde tutulan taşların yüzdesi (10–100). */
  density?: number;
  /** Çizgi yönüne göre sol/sağ normal ofseti (mm). */
  lineOffset?: number;
}

export interface PlacedStone {
  id: string;
  x: number;
  y: number;
  sizeId: string;
  ssCode: string;
  stoneDiameter: number;
  holeDiameter: number;
  colorHex: string;
}

export interface PlacementResult {
  stones: PlacedStone[];
  countsBySize: Record<string, number>;
  totalStones: number;
  elapsedMs: number;
  /** Gerçek motor çıktısında false. */
  isMockPreview: boolean;
  clearance?: {
    checkedStones: number;
    stone: { requiredGap: number; violations: number };
    hole: { requiredGap: number; violations: number };
  };
  boundary?: {stoneViolations:number;holeViolations:number};
  warningMessage?: string;
}

export type WorkerStatus = 'idle' | 'running' | 'ready' | 'error';

export interface PlacementWorkerRequest {
  requestId: number;
  shape: ShapePreset;
  sizes: StoneSizeSpec[];
  settings: PlacementSettings;
}

export interface PlacementWorkerResponse {
  requestId: number;
  ok: boolean;
  result?: PlacementResult;
  error?: string;
}



