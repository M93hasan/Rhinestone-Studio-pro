import type {ProfileSpec} from '../../engine/stone-profile.mjs';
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

export interface StoneSizeSpec extends ProfileSpec {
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

export type LayoutModeId =
  | 'free-mix'
  | 'density-gradient'
  | 'size-gradient'
  | 'diagonal-rows'
  | 'wave-rows'
  | 'zigzag-rows'
  | 'mosaic'
  | 'border-fill'
  | 'circular'
  | 'stepped-rings'
  | 'spiral'
  | 'radial-outward'
  | 'regional'
  | 'double-line'
  | 'multi-line'
  | 'line'
  | 'grid'
  | 'honeycomb'
  | 'contour';

export type GradientDirection = 'right' | 'left' | 'down' | 'up';
export type RadialDirection = 'uniform' | 'center-dense' | 'edge-dense';
export type DoubleLineSide = 'both' | 'left' | 'right';
export type BorderFillType = 'natural-mixed' | 'grid' | 'honeycomb';

export interface LayoutModeOption {
  id: LayoutModeId;
  name: string;
  description: string;
  available: boolean;
  badgeText: string;
}

export type GapBasis = 'stone' | 'hole';

export type PreviewDisplayMode = 'realistic' | 'technical' | 'holes' | 'both';

export type OptimizationLevel = 'quick' | 'balanced' | 'dense' | 'maximum' | 'ultra';

export type RatioMode = 'strict' | 'balanced' | 'density' | 'free-fill';

export interface OptimizationMetrics {
  totalStones: number;
  initialStoneCount: number;
  addedStones: number;
  stoneCoveragePercent: number;
  holeCoveragePercent: number;
  emptySpacePercent: number;
  minimumStoneGap: number | null;
  minimumHoleGap: number | null;
  collisionCount: number;
  boundaryViolationCount: number;
  targetRatios: Record<string, number>;
  actualRatios: Record<string, number>;
  elapsedMs: number;
  completedVariants: number;
}

export interface OptimizationProgress {
  progressPercent: number;
  currentVariant: number;
  totalVariants: number;
  initialStoneCount: number;
  bestStoneCount: number;
  bestCoveragePercent: number;
  elapsedMs: number;
  bestStones?: PlacedStone[];
}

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
  /** Seçilen taş boyları için kullanıcı tanımlı adet yüzdeleri (%) */
  sizeCounts?: Record<string, number>;
  sizeRatios?: Record<string, number>;
  /** Serbest Karışım modunda yerleşim kalitesi */
  optimizationLevel?: OptimizationLevel;
  /** Manuel taş oranları için sapma hassasiyeti */
  ratioMode?: RatioMode;
  /** Çizgi yönüne göre sol/sağ normal ofseti (mm). */
  lineOffset?: number;
  /** Yoğunluk yüzdesi (10–100): seyrek doğal, serbest karışım ve merkezden dışa için */
  density?: number;
  /** Dalga/zikzak genliği (mm) */
  waveAmplitude?: number;
  /** Dalga/zikzak dalga boyu (mm) */
  waveLength?: number;
  /** Çok sıralı çizgi takibinde her taraftaki sıra sayısı (1–5) */
  multiLineRows?: number;
  /** Bölgesel dizimde bölme yönü */
  regionAxis?: 'vertical' | 'horizontal';
  /** Bölgesel dizimde bölme yüzdesi (10–90) */
  regionSplit?: number;
  /** Bölgesel dizimde ilk bölge deseni */
  regionFirst?: BorderFillType;
  /** Bölgesel dizimde ikinci bölge deseni */
  regionSecond?: BorderFillType;
  regionThird?: BorderFillType;
  /** Geçiş yönü (yoğunluk ve boy geçişi modları için) */
  gradientAxis?: { start:Point2D; end:Point2D };
  gradientDirection?: GradientDirection;
  spreadLarge?: boolean;
  dispersion?: number;
  /** Başlangıç yoğunluğu yüzdesi (10–100) */
  startDensity?: number;
  /** Bitiş yoğunluğu yüzdesi (10–100) */
  endDensity?: number;
  /** Çapraz sıralar açısı (derece) */
  diagonalAngle?: number;
  /** Çapraz sıralarda satırlar arası boşluk (mm) */
  rowGap?: number;
  /** Dairesel ve spiral dizimde sıralar arası boşluk (mm) */
  ringGap?: number;
  /** Merkez noktası yatay kaydırması (% -50..50) */
  centerOffsetX?: number;
  /** Merkez noktası dikey kaydırması (% -50..50) */
  centerOffsetY?: number;
  /** Merkezden dışa modunda yoğunluk yönü */
  radialDirection?: RadialDirection;
  /** Çift çizgi takibinde çizgiden uzaklık (mm) */
  doubleLineOffset?: number;
  /** Çift çizgi takibinde taraf seçimi */
  doubleLineSide?: DoubleLineSide;
  /** Kenar ve iç dolgu modunda kenar taş boyu ID */
  borderSizeId?: string;
  contourSizeId?: string;
  /** Kenar ve iç dolgu modunda iç dolgu türü */
  borderFillType?: BorderFillType;
  /** Kenar ve iç dolgu modunda tek boy iç dolgu taş ID */
  fillSizeId?: string;
}

export interface PlacedStone extends ProfileSpec {
  angle?: number;
  manual?: boolean;
  contour?: boolean;
  groupId?: string;
  locked?: boolean;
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
  boundary?: { stoneViolations: number; holeViolations: number };
  warningMessage?: string;
  /** Seçilen yerleşim türü ve şekil uyumu hakkında açıklayıcı not veya uyarı */
  layoutWarning?: string;
  /** Seçilen taş boyları için hedeflenen adet oranları (%) */
  targetRatios?: Record<string, number>;
  /** Yerleşim sonucunda oluşan gerçek adet oranları (%) */
  actualRatios?: Record<string, number>;
  /** Hedef oran ile gerçekleşen oran arasında belirgin fark varsa bilgilendirme notu */
  ratioNotice?: string;
  /** Motor tarafından hesaplanan veya doğrulanan ayrıntılı yerleşim analizi */
  metrics?: OptimizationMetrics;
  /** Sonucun geçerlilik durumu */
  valid?: boolean;
  /** Motor uyarıları */
  warnings?: string[];
  /** Sonucun üretildiği optimizasyon seviyesi */
  optimizationLevel?: OptimizationLevel;
  /** Sonucun üretildiği oran hassasiyeti */
  ratioMode?: RatioMode;
}

export type WorkerStatus = 'idle' | 'running' | 'ready' | 'error';

export interface OptimizationRunOptions {
  optimizationLevel?: OptimizationLevel;
  ratioMode?: RatioMode;
  timeBudgetMs?: number;
  maxVariants?: number;
  initialStoneCount?: number;
  initialStones?: PlacedStone[];
  isExplicitOptimize?: boolean;
}

export type PlacementWorkerRequest =
  | {
      type: 'START_OPTIMIZATION';
      requestId: number;
      shape: ShapePreset;
      sizes: StoneSizeSpec[];
      settings: PlacementSettings;
      options?: OptimizationRunOptions;
    }
  | {
      type: 'CANCEL_OPTIMIZATION';
      requestId: number;
    };

export type PlacementWorkerResponse =
  | {
      type: 'OPTIMIZATION_PROGRESS';
      requestId: number;
      progress: OptimizationProgress;
    }
  | {
      type: 'OPTIMIZATION_RESULT';
      requestId: number;
      ok: true;
      result: PlacementResult;
    }
  | {
      type: 'OPTIMIZATION_ERROR';
      requestId: number;
      ok: false;
      error: string;
    };




