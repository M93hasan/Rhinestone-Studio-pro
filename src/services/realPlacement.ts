import { MAX_CUT_EXPORT_STONES } from './exportLimits';
import {stoneArea} from './forms';
import { combineContour } from './contourLayer';
import { absoluteAxis } from './gradientAxis';
import { placeStones } from '../../engine/placement.mjs';
import { placeDensityGradient, placeSizeGradient } from '../../engine/gradient-placement.mjs';
import { placeBorderAndFill } from '../../engine/border-fill-placement.mjs';
import {
  placeCircularRings,
  placeDiagonalRows,
  placeRadialOutward,
  placeSpiralStones,
} from '../../engine/pattern-placement.mjs';
import {
  placeWavyRows,
  placeMosaic,
  placeSteppedRings,
  placeRegional,
  placeMultipleLines,
} from '../../engine/extended-layouts.mjs';
import { placeDoubleLine } from '../../engine/double-line-placement.mjs';
import { checkClearances } from '../../engine/clearance.mjs';
import { placeContourStones } from '../../engine/contour-placement.mjs';
import { placeAlongLine } from '../../engine/line-placement.mjs';
import { placeGridStones } from '../../engine/grid-placement.mjs';
import { checkBoundaries } from './boundaryCheck';
import { runNaturalMixedOptimization } from './optimizerBridge';
import { computeShapeArea, buildPlacementResultFromStones, computeActualRatios, computePlacementMetrics } from './placementMetrics';
import { getNormalizedTargetRatios } from './ratioUtils';
import type { PlacedStone as EngineStone } from '../../engine/placement.mjs';
import type {
  OptimizationProgress,
  OptimizationRunOptions,
  PlacementResult,
  PlacementSettings,
  ShapePreset,
  StoneSizeSpec,
} from '../types/studio';

function buildPathRings(shape: ShapePreset) {
  const components = [{ outer: shape.outer, holes: shape.holes }, ...(shape.extraComponents ?? [])];
  return [
    ...components.flatMap((c, index) => [
      { points: c.outer, closed: index === 0 ? !shape.isOpen : true },
      ...c.holes.map((points) => ({ points, closed: true })),
    ]),
    ...(shape.detailContours ?? []).map((detail) => ({ points: detail.points, closed: true })),
    ...(shape.openPaths ?? []).map((openPath) => ({ points: openPath.points, closed: false })),
  ];
}

function cleanLinePoints(pts: ShapePreset['outer'], closed: boolean) {
  const cleaned: ShapePreset['outer'] = [];
  for (const p of pts) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-6) cleaned.push(p);
  }
  if (
    closed &&
    cleaned.length > 2 &&
    Math.hypot(cleaned[0].x - cleaned[cleaned.length - 1].x, cleaned[0].y - cleaned[cleaned.length - 1].y) <= 1e-6
  ) {
    cleaned.pop();
  }
  return cleaned;
}

export function calculatePlacement(shape: ShapePreset, sizes: StoneSizeSpec[], settings: PlacementSettings): PlacementResult {
  if (!sizes.length) throw new Error('Önizleme için en az bir taş boyu seçin.');
  const start = performance.now();
  const components = [{ outer: shape.outer, holes: shape.holes }, ...(shape.extraComponents ?? [])];
  let placed: EngineStone[] = [];
  let layoutWarning: string | undefined;

  const isLineMode =
    settings.layoutMode === 'line' ||
    settings.layoutMode === 'double-line' ||
    settings.layoutMode === 'multi-line';
  const sizeIds = sizes.map((s) => s.id);
  const supportsRatios =
    settings.layoutMode === 'free-mix' ||
    (settings.layoutMode === 'border-fill' && (settings.borderFillType ?? 'natural-mixed') === 'natural-mixed');
  const hasExplicitRatios = supportsRatios && settings.sizeRatios !== undefined;
  const targetRatios = hasExplicitRatios ? getNormalizedTargetRatios(settings.sizeRatios, sizeIds) : undefined;
  const activeEngineRatios = hasExplicitRatios
    ? Object.fromEntries(sizeIds.map((id) => [id, Math.max(0, settings.sizeRatios?.[id] ?? 0)]))
    : undefined;

  if (settings.layoutMode === 'line') {
    const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
    const rings = buildPathRings(shape);
    const diameter = Math.max(size.stoneDiameter,size.holeDiameter);
    const minDistance = diameter + settings.gap;
    const cells = new Map<string, EngineStone[]>();
    placed = rings
      .flatMap((r) => {
        const pts = cleanLinePoints(r.points, r.closed);
        if (r.closed ? pts.length < 3 : pts.length < 2) return [];
        return placeAlongLine({ points: pts, closed: r.closed, size, gap: settings.gap, gapBasis: 'both', normalOffset: settings.lineOffset ?? 0 }).stones;
      })
      .reduce<EngineStone[]>((kept, stone) => {
        const x = Math.floor(stone.x / minDistance);
        const y = Math.floor(stone.y / minDistance);
        let collision = false;
        for (let dx = -1; dx <= 1 && !collision; dx++) {
          for (let dy = -1; dy <= 1 && !collision; dy++) {
            collision = (cells.get(`${x + dx},${y + dy}`) ?? []).some(
              (prev) => Math.hypot(prev.x - stone.x, prev.y - stone.y) + 1e-9 < minDistance,
            );
          }
        }
        if (!collision) {
          kept.push(stone);
          const key = `${x},${y}`;
          const cell = cells.get(key) ?? [];
          cell.push(stone);
          cells.set(key, cell);
        }
        return kept;
      }, []);
  } else if (settings.layoutMode === 'multi-line') {
    const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
    placed = placeMultipleLines({
      rings: buildPathRings(shape),
      size,
      gap: settings.gap,
      gapBasis: 'both',
      lineOffset: settings.doubleLineOffset ?? 1.0,
      side: settings.doubleLineSide ?? 'both',
      rowCount: settings.multiLineRows ?? 2,
    });
  } else if (settings.layoutMode === 'double-line') {
    const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
    const rings = buildPathRings(shape);
    placed = placeDoubleLine({
      rings,
      size,
      gap: settings.gap,
      gapBasis: 'both',
      lineOffset: settings.doubleLineOffset ?? 1.0,
      side: settings.doubleLineSide ?? 'both',
    });
  } else {
    if (shape.isOpen) throw new Error('Açık çizgiler için çizgi takibi, çift çizgi veya çok sıralı çizgi takibini seçin.');

    if (settings.layoutMode === 'wave-rows' || settings.layoutMode === 'zigzag-rows') {
      const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
      placed = components.flatMap((component) =>
        placeWavyRows({
          outer: component.outer,
          holes: component.holes,
          size,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: 'both',
          amplitude: settings.waveAmplitude ?? 2,
          wavelength: settings.waveLength ?? 16,
          zigzag: settings.layoutMode === 'zigzag-rows',
        }),
      );
    } else if (settings.layoutMode === 'mosaic') {
      placed = components.flatMap((component) =>
        placeMosaic({
          outer: component.outer,
          holes: component.holes,
          sizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: 'both',
        }),
      );
    } else if (settings.layoutMode === 'stepped-rings') {
      placed = components.flatMap((component) =>
        placeSteppedRings({
          outer: component.outer,
          holes: component.holes,
          sizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: 'both',
          ringGap: settings.ringGap ?? 0.8,
        }),
      );
    } else if (settings.layoutMode === 'regional') {
      placed = components.flatMap((component) =>
        placeRegional({
          outer: component.outer,
          holes: component.holes,
          sizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: 'both',
          step: settings.step,
          seed: settings.seed,
          axis: settings.regionAxis ?? 'vertical',
          split: settings.regionSplit ?? 50,
          first: settings.regionFirst ?? 'grid',
          third: settings.regionThird,
          second: settings.regionSecond ?? 'natural-mixed',
        }),
      );
    } else if (settings.layoutMode === 'contour') {
      const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
      placed = components.flatMap((component) =>
        placeContourStones({
          outer: component.outer,
          holes: component.holes,
          size,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: 'both',
        }),
      );
    } else if (settings.layoutMode === 'grid' || settings.layoutMode === 'honeycomb') {
      const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
      const pattern = settings.layoutMode;
      placed = components.flatMap((component) =>
        placeGridStones({
          outer: component.outer,
          holes: component.holes,
          size,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: 'both',
          pattern,
        }),
      );
    } else if (settings.layoutMode === 'density-gradient') {
      const axis = settings.gradientAxis && absoluteAxis(shape,settings.gradientAxis);
      placed = components.flatMap((component) =>
        placeDensityGradient({
          outer: component.outer,
          holes: component.holes,
          sizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: 'both',
          direction: settings.gradientDirection ?? 'right',
          axis,
          startDensity: settings.startDensity ?? 100,
          endDensity: settings.endDensity ?? 20,
          step: Math.max(0.6, settings.step * 0.65),
          seed: settings.seed,
        }),
      );
    } else if (settings.layoutMode === 'size-gradient') {
      if (sizes.length < 2) {
        layoutWarning = 'Boy geçişi için 2 veya daha fazla taş boyu seçin; şu an yalnızca seçili tek boy kullanıldı.';
      }
      placed = components.flatMap((component) =>
        placeSizeGradient({
          outer: component.outer,
          holes: component.holes,
          sizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: 'both',
          direction: settings.gradientDirection ?? 'right',
          step: Math.max(0.6, settings.step * 0.6),
          seed: settings.seed,
        }),
      );
    } else if (settings.layoutMode === 'diagonal-rows') {
      const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
      placed = components.flatMap((component) =>
        placeDiagonalRows({
          outer: component.outer,
          holes: component.holes,
          size,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: 'both',
          angleDeg: settings.diagonalAngle ?? 45,
          rowGap: settings.rowGap ?? 1.0,
        }),
      );
    } else if (settings.layoutMode === 'border-fill') {
      const borderSize =
        sizes.find((s) => s.id === settings.borderSizeId) ??
        sizes.find((s) => s.id === settings.lineSizeId) ??
        sizes[0];
      const fillSize =
        sizes.find((s) => s.id === settings.fillSizeId) ??
        sizes[sizes.length - 1];
      const fillType = settings.borderFillType ?? 'natural-mixed';
      placed = components.flatMap((component) =>
        placeBorderAndFill({
          outer: component.outer,
          holes: component.holes,
          borderSize,
          tagContour:true,
          fillType,
          fillSizes: sizes,
          fillSize,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: 'both',
          step: settings.step,
          seed: settings.seed,
          ratios: fillType === 'natural-mixed' ? activeEngineRatios : undefined,
        }),
      );
    } else if (settings.layoutMode === 'circular' || settings.layoutMode === 'spiral') {
      const size = sizes.find((s) => s.id === settings.lineSizeId) ?? sizes[0];
      const warnings: string[] = [];
      placed = components.flatMap((component) => {
        const out =
          settings.layoutMode === 'circular'
            ? placeCircularRings({
                outer: component.outer,
                holes: component.holes,
                size,
                gap: settings.gap,
                edgeGap: settings.edgeGap,
                gapBasis: 'both',
                centerOffsetX: settings.centerOffsetX ?? 0,
                centerOffsetY: settings.centerOffsetY ?? 0,
                ringGap: settings.ringGap ?? 0.8,
              })
            : placeSpiralStones({
                outer: component.outer,
                holes: component.holes,
                size,
                gap: settings.gap,
                edgeGap: settings.edgeGap,
                gapBasis: 'both',
                centerOffsetX: settings.centerOffsetX ?? 0,
                centerOffsetY: settings.centerOffsetY ?? 0,
                ringGap: settings.ringGap ?? 0.8,
              });
        if (out.warning) warnings.push(out.warning);
        return out.stones;
      });
      if (warnings.length > 0 && placed.length === 0) layoutWarning = warnings[0];
      else if (warnings.length > 0) layoutWarning = warnings[0];
      if (components.length > 1 && !layoutWarning) {
        layoutWarning = 'Çok parçalı şekillerde dairesel/spiral merkez her parça için ayrı hesaplanır.';
      }
    } else if (settings.layoutMode === 'radial-outward') {
      const warnings: string[] = [];
      placed = components.flatMap((component) => {
        const out = placeRadialOutward({
          outer: component.outer,
          holes: component.holes,
          sizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: 'both',
          centerOffsetX: settings.centerOffsetX ?? 0,
          centerOffsetY: settings.centerOffsetY ?? 0,
          density: settings.density ?? 75,
          radialDirection: settings.radialDirection ?? 'center-dense',
          seed: settings.seed,
        });
        if (out.warning) warnings.push(out.warning);
        return out.stones;
      });
      if (warnings.length > 0) layoutWarning = warnings[0];
    } else {
      placed = components.flatMap((component) =>
        placeStones({
          outer: component.outer,
          holes: component.holes,
          sizes,
          gap: settings.gap,
          edgeGap: settings.edgeGap,
          gapBasis: 'both',
          step: settings.step,
          seed: settings.seed,
          ratios: activeEngineRatios,
        }),
      );
    }
  }

  if (components.length > 1 && !isLineMode) {
    const diameter = (s: { stoneDiameter: number; holeDiameter: number }) =>
      Math.max(s.stoneDiameter,s.holeDiameter);
    const cellSize = Math.max(...sizes.map((s) => diameter(s))) + settings.gap;
    const cells = new Map<string, EngineStone[]>();
    placed = placed.filter((stone) => {
      const x = Math.floor(stone.x / cellSize);
      const y = Math.floor(stone.y / cellSize);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (
            (cells.get(`${x + dx},${y + dy}`) ?? []).some(
              (prev) =>
                Math.hypot(prev.x - stone.x, prev.y - stone.y) + 1e-9 <
                (diameter(prev) + diameter(stone)) / 2 + settings.gap,
            )
          ) {
            return false;
          }
        }
      }
      const key = `${x},${y}`;
      const cell = cells.get(key) ?? [];
      cell.push(stone);
      cells.set(key, cell);
      return true;
    });
  }
  // Keep a deterministic proportion of each size; thinning never moves or resizes stones.
  if (settings.layoutMode !== 'radial-outward' && (settings.density ?? 100) < 100) {
    const density = Math.max(10, Math.min(100, settings.density ?? 100));
    const groups = new Map<string, Array<{ index: number; score: number }>>();
    placed.forEach((stone, index) => {
      let n = (index + 1) ^ Math.trunc(settings.seed);
      n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
      const score = (n ^ (n >>> 16)) >>> 0;
      const group = groups.get(stone.id) ?? []; group.push({ index, score }); groups.set(stone.id, group);
    });
    const keep = new Set<number>();
    for (const group of groups.values()) {
      group.sort((a, b) => a.score - b.score || a.index - b.index);
      for (const item of group.slice(0, Math.round(group.length * density / 100))) keep.add(item.index);
    }
    placed = placed.filter((_, index) => keep.has(index));
  }
  if (placed.length === 0 && !layoutWarning) {
    const allZero = targetRatios && Object.values(targetRatios).every((v) => v <= 0);
    layoutWarning = allZero
      ? 'Seçili taş boylarının oranı %0 olduğu için taş yerleştirilmedi.'
      : 'Seçili ayarlarla taş yerleşemedi.';
  }
  const lookup = new Map(sizes.map(size => [size.id, size]));
  const countsBySize: Record<string, number> = Object.fromEntries(sizes.map(size => [size.id, 0]));
  const stones = placed.map((stone, index) => {
    const size = lookup.get(stone.id);
    if (!size) throw new Error('Bilinmeyen taş boyu.');
    countsBySize[size.id]++;
    return {
      ...stone,
      id: `${size.id}-${index + 1}`,
      sizeId: size.id,
      form:size.form,width:size.width,height:size.height, ssCode: size.ssCode,
      colorHex: size.colorHex,
    };
  });

  const actualRatios = computeActualRatios(countsBySize, sizes, stones.length);

  let ratioNotice: string | undefined;
  if (
    targetRatios &&
    stones.length > 0 &&
    sizes.length >= 2 &&
    settings.layoutMode !== 'border-fill'
  ) {
    const maxDiff = Math.max(
      ...sizes.map((s) => Math.abs((actualRatios[s.id] ?? 0) - (targetRatios[s.id] ?? 0))),
    );
    if (maxDiff >= 5) {
      ratioNotice =
        'Geometrik alan ve taş arası mesafe sınırları nedeniyle gerçekleşen adet oranları hedeflenen yüzdenin biraz dışında oluştu.';
    }
  }

  const elapsedMs = Math.round(performance.now() - start);
  const clearance = checkClearances(placed, { stoneGap: settings.gap, holeGap: settings.gap, maxExamples: 0 });
  const boundary = isLineMode ? undefined : checkBoundaries(shape, placed, settings.edgeGap);
  const metrics = computePlacementMetrics({
    shape,
    stones,
    sizes,
    settings,
    countsBySize,
    targetRatios,
    actualRatios,
    clearance,
    boundary,
    elapsedMs,
    initialStoneCount: stones.length,
    completedVariants: 1,
  });
  const valid =
    clearance.stone.violations === 0 &&
    clearance.hole.violations === 0 &&
    (!boundary || (boundary.stoneViolations === 0 && boundary.holeViolations === 0));

  return {
    stones,
    countsBySize,
    totalStones: stones.length,
    elapsedMs,
    isMockPreview: false,
    targetRatios,
    actualRatios,
    ratioNotice,
    clearance,
    boundary,
    metrics,
    valid,
    warnings: layoutWarning ? [layoutWarning] : [],
    optimizationLevel: settings.optimizationLevel ?? 'dense',
    ratioMode: settings.ratioMode ?? 'balanced',
    warningMessage: 'Yerleşim ve kesim için gerçek taş çapları kullanılır.',
    layoutWarning,
  };
}

export async function runPlacementAsync(
  shape: ShapePreset,
  sizes: StoneSizeSpec[],
  settings: PlacementSettings,
  options?: OptimizationRunOptions & {
    onProgress?: (progress: OptimizationProgress) => void;
    shouldCancel?: () => boolean;
  },
): Promise<PlacementResult> {
  if (!sizes.length) throw new Error('Önizleme için en az bir taş boyu seçin.');
  if (
    shape.isOpen &&
    settings.layoutMode !== 'line' &&
    settings.layoutMode !== 'double-line' &&
    settings.layoutMode !== 'multi-line'
  ) {
    throw new Error('Açık çizgiler için çizgi takibi, çift çizgi veya çok sıralı çizgi takibini seçin.');
  }

  if (settings.contourSizeId) {
    const fillSizes=sizes.filter(s=>settings.selectedSizeIds.includes(s.id));
    const edgeSize=sizes.find(s=>s.id===settings.contourSizeId);
    const base:PlacementSettings={...settings,contourSizeId:undefined};
    if (settings.layoutMode==='border-fill') {
      base.layoutMode=settings.borderFillType==='grid' || settings.borderFillType==='honeycomb'
        ? settings.borderFillType : 'free-mix';
      base.lineSizeId=settings.fillSizeId;
    }
    // These modes already provide their own border or have no closed area.
    if (!edgeSize || shape.isOpen || settings.layoutMode==='contour')
      return runPlacementAsync(shape,fillSizes,base,options);
    const start=performance.now();
    const line=settings.layoutMode==='line' || settings.layoutMode==='double-line' || settings.layoutMode==='multi-line';
    const lineSize=fillSizes.find(s=>s.id===settings.lineSizeId) ?? fillSizes[0];
    const extraMultiRows = settings.layoutMode === 'multi-line'
      ? Math.max(0, (settings.multiLineRows ?? 2) - 1) * ((lineSize?.stoneDiameter ?? 0) + settings.gap)
      : 0;
    const lineBand=line ? (lineSize?.stoneDiameter ?? 0)/2+settings.gap+
      (settings.layoutMode==='line'?Math.abs(settings.lineOffset ?? 0):(settings.doubleLineOffset ?? 1) + extraMultiRows) : 0;
    const edge=calculatePlacement(shape,[edgeSize],{...base,layoutMode:'contour',density:100,
      selectedSizeIds:[edgeSize.id],lineSizeId:edgeSize.id,edgeGap:settings.edgeGap+lineBand})
      .stones.map(s=>({...s,contour:true,id:'contour:'+s.id}));
    const area=computeShapeArea(shape);
    const edgeCoverage=area>0 ? edge.length*stoneArea(edgeSize)*100/area : 0;
    const join=(stones:PlacementResult["stones"])=>combineContour(edge,stones,sizes,settings.gap);
    const inset=edge.length && !line ? edgeSize.stoneDiameter+settings.gap+0.0001 : 0;
    const fill=await runPlacementAsync(shape,fillSizes,{...base,edgeGap:settings.edgeGap+inset},{
      ...options,
      onProgress:options?.onProgress ? progress=>{
        const bestStones=progress.bestStones && join(progress.bestStones);
        const bestCoveragePercent=bestStones && area>0
          ? bestStones.reduce((sum,s)=>sum+stoneArea(s),0)*100/area
          : progress.bestCoveragePercent+edgeCoverage;
        options.onProgress?.({...progress,bestStones,bestCoveragePercent,
          initialStoneCount:progress.initialStoneCount+edge.length,
          bestStoneCount:bestStones?.length ?? progress.bestStoneCount+edge.length});
      } : undefined,
    });
    const stones=join(fill.stones);
    const layoutWarning=!edge.length ? 'Kontur taşı sığmadı. Daha küçük bir boy seçin.' :
      stones.length===edge.length ? 'Yalnızca kontur sığdı. İç dolgu için daha küçük taş seçin.' : fill.layoutWarning;
    return buildPlacementResultFromStones({shape,settings,sizes,stones,layoutWarning,
      elapsedMs:performance.now()-start,initialStoneCount:options?.initialStoneCount ?? stones.length,
      completedVariants:fill.metrics?.completedVariants,optimizationLevel:fill.optimizationLevel,ratioMode:fill.ratioMode});
  }

  const shouldUseOptimizer =
    !shape.isOpen && (settings.layoutMode === 'free-mix' || options?.isExplicitOptimize === true);

  if (shouldUseOptimizer) {
    const optimizationLevel = options?.optimizationLevel ?? settings.optimizationLevel ?? 'dense';
    const ratioMode = options?.ratioMode ?? settings.ratioMode ?? 'balanced';
    const targets = settings.layoutMode === 'free-mix' ? settings.sizeCounts : undefined;
    const counts = Object.fromEntries(sizes.map(s => [s.id,targets?.[s.id] ?? 0]));
    const total = Object.values(counts).reduce((sum,n)=>sum+n,0);
    if (targets && (total>MAX_CUT_EXPORT_STONES || Object.values(counts).some(n=>!Number.isSafeInteger(n) || n<0)))
      throw new Error('Taş adetleri tam sayı ve toplam en fazla 20.000 olmalı.');
    const start=performance.now();
    const result = await runNaturalMixedOptimization({
      shape,
      sizes,
      settings: targets ? {...settings,sizeRatios:counts,density:100} : {...settings,sizeCounts:undefined},
      optimizationLevel,
      ratioMode: targets ? 'strict' : ratioMode,
      timeBudgetMs: options?.timeBudgetMs,
      maxVariants: options?.maxVariants,
      initialStoneCount: options?.initialStoneCount,
      onProgress: options?.onProgress,
      shouldCancel: options?.shouldCancel,
    });
    if (!targets) return result;
    // Several disconnected pieces share a single count budget.
    const remaining = {...counts};
    const stones = result.stones.filter(s => {
      if (!remaining[s.sizeId]) return false;
      remaining[s.sizeId]--;
      return true;
    });
    const missing = sizes.filter(s=>remaining[s.id]).map(s=>s.ssCode+' × '+remaining[s.id]);
    return buildPlacementResultFromStones({shape,sizes,stones,settings:{...settings,sizeRatios:counts},
      elapsedMs:performance.now()-start,optimizationLevel,ratioMode:'strict',
      completedVariants:result.metrics?.completedVariants,
      layoutWarning: missing.length ? 'Hedefe ulaşılamadı. Eksik taşlar: '+missing.join(', ')
        : !total ? 'En az bir adet girin.' : undefined});
  }

  const result = calculatePlacement(shape, sizes, settings);
  if (options?.initialStoneCount !== undefined && result.metrics) {
    result.metrics = {
      ...result.metrics,
      initialStoneCount: options.initialStoneCount,
      addedStones: result.totalStones - options.initialStoneCount,
    };
  }
  return result;
}
