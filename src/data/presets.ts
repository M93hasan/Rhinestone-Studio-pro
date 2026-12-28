import type { LayoutModeOption, Point2D, ShapePreset, StoneSizeSpec } from '../types/studio';

function buildHeartPolygon(scale = 1): Point2D[] {
  const pts: Point2D[] = [];
  const steps = 48;
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = -(
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t)
    );
    pts.push({
      x: Number(((x + 18) * scale).toFixed(2)),
      y: Number(((y + 16) * scale).toFixed(2)),
    });
  }
  return pts;
}

function buildStarPolygon(cx: number, cy: number, outerR: number, innerR: number, spikes = 5): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const angle = (i * Math.PI) / spikes - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push({
      x: Number((cx + Math.cos(angle) * r).toFixed(2)),
      y: Number((cy + Math.sin(angle) * r).toFixed(2)),
    });
  }
  return pts;
}

function buildCirclePolygon(cx: number, cy: number, r: number, segments = 40): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push({
      x: Number((cx + Math.cos(a) * r).toFixed(2)),
      y: Number((cy + Math.sin(a) * r).toFixed(2)),
    });
  }
  return pts;
}

function computeBounds(pts: Point2D[]): { widthMm: number; heightMm: number } {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    widthMm: Number((Math.max(...xs) - Math.min(...xs)).toFixed(1)),
    heightMm: Number((Math.max(...ys) - Math.min(...ys)).toFixed(1)),
  };
}

const heartOuter = buildHeartPolygon(2.1);
const heartBounds = computeBounds(heartOuter);

const ringOuter = buildCirclePolygon(42, 42, 40, 48);
const ringHole = buildCirclePolygon(42, 42, 18, 36).reverse();
const ringBounds = computeBounds(ringOuter);

const starOuter = buildStarPolygon(45, 45, 43, 19, 5);
const starBounds = computeBounds(starOuter);

const letterAOuter: Point2D[] = [
  { x: 38, y: 4 },
  { x: 46, y: 4 },
  { x: 80, y: 88 },
  { x: 64, y: 88 },
  { x: 56, y: 66 },
  { x: 28, y: 66 },
  { x: 20, y: 88 },
  { x: 4, y: 88 },
];
const letterAHole: Point2D[] = [
  { x: 42, y: 24 },
  { x: 33, y: 51 },
  { x: 51, y: 51 },
];
const letterABounds = computeBounds(letterAOuter);

export const SHAPE_PRESETS: ShapePreset[] = [
  {
    id: 'open-line',
    name: 'Açık Çizgi',
    description: 'Çizgi takibi için açık örnek',
    hasHoles: false,
    isOpen: true,
    outer: [{x:4,y:30},{x:18,y:12},{x:38,y:32},{x:58,y:10},{x:76,y:26}],
    holes: [],
    widthMm: 72,
    heightMm: 22,
  },
  {
    id: 'heart',
    name: 'Klasik Kalp',
    description: 'Eğrisel hatlı tek parça örnek şekil',
    hasHoles: false,
    outer: heartOuter,
    holes: [],
    ...heartBounds,
  },
  {
    id: 'ring',
    name: 'Çift Halka',
    description: 'İç boşluklu dairesel çerçeve',
    hasHoles: true,
    outer: ringOuter,
    holes: [ringHole],
    ...ringBounds,
  },
  {
    id: 'letter-a',
    name: 'Harf "A" (Delikli)',
    description: 'Keskin köşeli ve iç boşluklu test formu',
    hasHoles: true,
    outer: letterAOuter,
    holes: [letterAHole],
    ...letterABounds,
  },
  {
    id: 'star',
    name: 'Beşgen Yıldız',
    description: 'Dar uçlu bölgelerde küçük taş testi',
    hasHoles: false,
    outer: starOuter,
    holes: [],
    ...starBounds,
  },
];

// Approximate flatback SS diameters; actual stones vary by maker. Both values remain editable.
// Reference: Swarovski Flat Backs SS26 size chart, "Sizes".
export const STONE_SIZE_CATALOG: StoneSizeSpec[] = [
  { id: 'ss3', ssCode: 'SS3', label: 'Yaklaşık', stoneDiameter: 1.4, holeDiameter: 1.4, colorHex: '#2563eb' },
  { id: 'ss4', ssCode: 'SS4', label: 'Yaklaşık', stoneDiameter: 1.6, holeDiameter: 1.6, colorHex: '#4f46e5' },
  { id: 'ss5', ssCode: 'SS5', label: 'Yaklaşık', stoneDiameter: 1.8, holeDiameter: 1.8, colorHex: '#7c3aed' },
  {
    id: 'ss6',
    ssCode: 'SS6',
    label: 'Çok Küçük',
    stoneDiameter: 2.0,
    holeDiameter: 2.2,
    colorHex: '#0284c7',
  },
  { id: 'ss7', ssCode: 'SS7', label: 'Yaklaşık', stoneDiameter: 2.2, holeDiameter: 2.2, colorHex: '#0369a1' },
  { id: 'ss8', ssCode: 'SS8', label: 'Yaklaşık', stoneDiameter: 2.4, holeDiameter: 2.4, colorHex: '#0891b2' },
  { id: 'ss9', ssCode: 'SS9', label: 'Yaklaşık', stoneDiameter: 2.6, holeDiameter: 2.6, colorHex: '#0d9488' },
  {
    id: 'ss10',
    ssCode: 'SS10',
    label: 'Küçük',
    stoneDiameter: 2.8,
    holeDiameter: 3.0,
    colorHex: '#0f766e',
  },
  { id: 'ss12', ssCode: 'SS12', label: 'Yaklaşık', stoneDiameter: 3.2, holeDiameter: 3.2, colorHex: '#16a34a' },
  { id: 'ss14', ssCode: 'SS14', label: 'Yaklaşık', stoneDiameter: 3.5, holeDiameter: 3.5, colorHex: '#65a30d' },
  {
    id: 'ss16',
    ssCode: 'SS16',
    label: 'Orta',
    stoneDiameter: 4.0,
    holeDiameter: 4.2,
    colorHex: '#d97706',
  },
  {
    id: 'ss20',
    ssCode: 'SS20',
    label: 'Büyük',
    stoneDiameter: 4.8,
    holeDiameter: 5.0,
    colorHex: '#c2410c',
  },
  { id: 'ss24', ssCode: 'SS24', label: 'Yaklaşık', stoneDiameter: 5.4, holeDiameter: 5.4, colorHex: '#b45309' },
  {
    id: 'ss30',
    ssCode: 'SS30',
    label: 'Ekstra Büyük',
    stoneDiameter: 6.4,
    holeDiameter: 6.6,
    colorHex: '#be123c',
  },
  { id: 'ss34', ssCode: 'SS34', label: 'Yaklaşık', stoneDiameter: 7.2, holeDiameter: 7.2, colorHex: '#be123c' },
  { id: 'ss40', ssCode: 'SS40', label: 'Yaklaşık', stoneDiameter: 8.5, holeDiameter: 8.5, colorHex: '#be185d' },
  { id: 'ss48', ssCode: 'SS48', label: 'Yaklaşık', stoneDiameter: 11.1, holeDiameter: 11.1, colorHex: '#9d174d' },
];

export const LAYOUT_MODES: LayoutModeOption[] = [
  { id:'wave-rows', name:'Dalga Dizimi', description:'Taşları ayarlanabilir dalgalı sıralar boyunca dizer.', available:true, badgeText:'Dalga' },
  { id:'zigzag-rows', name:'Zikzak Dizimi', description:'Kırık zikzak çizgiler boyunca sıralar oluşturur.', available:true, badgeText:'Zikzak' },
  { id:'mosaic', name:'Mozaik Dizimi', description:'Seçili taşları boy ve renkleriyle dönüşümlü dizer.', available:true, badgeText:'Mozaik' },
  { id:'multi-line', name:'Çok Sıralı Çizgi Takibi', description:'Çizginin seçilen taraflarına birden fazla paralel sıra dizer.', available:true, badgeText:'Çok sıra' },
  { id:'stepped-rings', name:'Kademeli Halka', description:'Merkezden dışa doğru taş boylarını değiştirir.', available:true, badgeText:'Halka' },
  { id:'regional', name:'Bölgesel Dizim', description:'Şekli ikiye ayırıp her bölgede farklı dizim kullanır.', available:true, badgeText:'Bölgeler' },
  {
    id: 'natural-mixed',
    name: 'Doğal Karışık — Sık',
    description: 'Büyük taşları yerleştirdikten sonra aralardaki boşluklara küçük taşları dener.',
    available: true,
    badgeText: 'Karışık',
  },
  {
    id: 'natural-sparse',
    name: 'Doğal Karışık — Seyrek',
    description: 'Seçili taş boylarını daha geniş aralıklarla ve ayarlanabilir yoğunlukta ferah dağıtır.',
    available: true,
    badgeText: 'Ferah',
  },
  {
    id: 'free-mix',
    name: 'Serbest Karışım',
    description: 'Seçili boyları rastgele görünümlü ama kontrollü biçimde harmanlar; yeni varyasyon üretir.',
    available: true,
    badgeText: 'Organik',
  },
  {
    id: 'density-gradient',
    name: 'Yoğundan Seyreğe Geçiş',
    description: 'Seçilen yönde sık dizimden seyrek dizime yumuşak yoğunluk geçişi uygular.',
    available: true,
    badgeText: 'Geçiş',
  },
  {
    id: 'size-gradient',
    name: 'Büyükten Küçüğe Geçiş',
    description: 'Seçilen yönde büyük taşlardan küçük taşlara kademeli boy geçişi oluşturur.',
    available: true,
    badgeText: 'Boy Geçişi',
  },
  {
    id: 'diagonal-rows',
    name: 'Çapraz Sıralar',
    description: 'Şeklin içinde açısı ve satırlar arası mesafesi ayarlanabilen düzenli açılı sıralar dizer.',
    available: true,
    badgeText: 'Açılı',
  },
  {
    id: 'border-fill',
    name: 'Kenar ve İç Dolgu',
    description: 'Önce dış ve iç sınırları çerçeveler, kalan alanı seçilen dolgu türüyle doldurur.',
    available: true,
    badgeText: 'Karma',
  },
  {
    id: 'circular',
    name: 'Dairesel (Halka) Dizim',
    description: 'Merkez çevresinde birbirinden ayrı eş merkezli dairesel halkalar oluşturur.',
    available: true,
    badgeText: 'Halka',
  },
  {
    id: 'spiral',
    name: 'Spiral Dizim',
    description: 'Merkezden dışa kesintisiz tek bir spiral hat boyunca taşları yerleştirir.',
    available: true,
    badgeText: 'Spiral',
  },
  {
    id: 'radial-outward',
    name: 'Merkezden Dışa',
    description: 'Merkezden ışınsal hatlarla dışa yayılır; yoğunluk ve yön seçimi sunar (halka/spiral değildir).',
    available: true,
    badgeText: 'Işınsal',
  },
  {
    id: 'double-line',
    name: 'Çift Çizgi Takibi',
    description: 'Açık veya kapalı çizginin tek ya da iki yanında paralel taş sıraları oluşturur.',
    available: true,
    badgeText: 'Paralel',
  },
  {
    id: 'line',
    name: 'Çizgi Takibi',
    description: 'Açık çizgiyi veya kapalı şeklin dış ve iç hatlarını tek taş boyuyla izler.',
    available: true,
    badgeText: 'Çizgi',
  },
  {
    id: 'contour',
    name: 'Sınır Takibi',
    description: 'Dış hat içinden ve iç boşluk çevresinden kenar payını koruyarak sıralı dizim.',
    available: true,
    badgeText: 'Hazır',
  },
  {
    id: 'grid',
    name: 'Düzenli Izgara',
    description: 'Eşit satır ve sütun aralıklı klasik tek boy dizilim.',
    available: true,
    badgeText: 'Hazır',
  },
  {
    id: 'honeycomb',
    name: 'Bal Peteği',
    description: 'Kaydırmalı satırlarla sıkı altıgen tek boy dolgu.',
    available: true,
    badgeText: 'Hazır',
  },
];


