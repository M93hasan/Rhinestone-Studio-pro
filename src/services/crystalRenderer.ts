import {profile} from '../../engine/stone-profile.mjs';
import type { PlacedStone, PreviewDisplayMode } from '../types/studio';

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function parseHexColor(hex: string): RgbColor {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  return { r: 194, g: 109, b: 31 };
}

function mixRgb(a: RgbColor, b: RgbColor, t: number, alpha = 1): string {
  const clamped = Math.max(0, Math.min(1, t));
  const r = Math.round(a.r + (b.r - a.r) * clamped);
  const g = Math.round(a.g + (b.g - a.g) * clamped);
  const bl = Math.round(a.b + (b.b - a.b) * clamped);
  return alpha >= 0.999 ? `rgb(${r}, ${g}, ${bl})` : `rgba(${r}, ${g}, ${bl}, ${alpha.toFixed(3)})`;
}

const WHITE: RgbColor = { r: 255, g: 255, b: 255 };
const DEEP_NAVY: RgbColor = { r: 12, g: 16, b: 28 };
const SPRITE_BUCKETS = [24, 32, 44, 60, 80, 108, 144, 192];

function pickSpriteDiameter(pxDiameter: number): number {
  for (let i = 0; i < SPRITE_BUCKETS.length; i++) {
    if (pxDiameter <= SPRITE_BUCKETS[i]) return SPRITE_BUCKETS[i];
  }
  return 192;
}

interface CachedSprite {
  canvas: HTMLCanvasElement;
  logicalRadiusRatio: number; // radius / canvasSize
}

export class CrystalSpriteCache {
  private readonly cache = new Map<string, CachedSprite>();
  private readonly maxEntries = 140;

  getCrystalSprite(colorHex: string, targetPxDiameter: number): CachedSprite {
    const spritePx = pickSpriteDiameter(targetPxDiameter);
    const key = `crystal:${colorHex.toLowerCase()}:${spritePx}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    if (this.cache.size >= this.maxEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }

    const pad = Math.max(4, Math.round(spritePx * 0.16));
    const totalSize = spritePx + pad * 2;
    const canvas = document.createElement('canvas');
    canvas.width = totalSize;
    canvas.height = totalSize;
    const ctx = canvas.getContext('2d');
    const radius = spritePx / 2;

    if (ctx) {
      drawSwarovskiCrystal(ctx, totalSize / 2, totalSize / 2, radius, colorHex);
    }

    const entry: CachedSprite = {
      canvas,
      logicalRadiusRatio: radius / totalSize,
    };
    this.cache.set(key, entry);
    return entry;
  }
}

/**
 * Tek bir Swarovski tipi çok yüzeyli kristal taş sprite'ı çizer.
 */
function drawSwarovskiCrystal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  colorHex: string,
): void {
  const base = parseHexColor(colorHex);
  const lightAngle = -Math.PI * 0.72; // Upper-left studio key light
  const lx = Math.cos(lightAngle);
  const ly = Math.sin(lightAngle);

  // 1. Soft 3D contact shadow under stone
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx + r * 0.08, cy + r * 0.11, r * 1.03, 0, Math.PI * 2);
  const shadowGrad = ctx.createRadialGradient(
    cx + r * 0.08,
    cy + r * 0.11,
    r * 0.35,
    cx + r * 0.08,
    cy + r * 0.11,
    r * 1.06,
  );
  shadowGrad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
  shadowGrad.addColorStop(0.75, 'rgba(15, 23, 42, 0.14)');
  shadowGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.fill();
  ctx.restore();

  // 2. Clip to crystal circular girdle silhouette
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // Base internal refraction body radial gradient
  const bodyGrad = ctx.createRadialGradient(
    cx + lx * r * 0.28,
    cy + ly * r * 0.28,
    r * 0.05,
    cx,
    cy,
    r,
  );
  bodyGrad.addColorStop(0, mixRgb(base, WHITE, 0.62));
  bodyGrad.addColorStop(0.45, mixRgb(base, WHITE, 0.12));
  bodyGrad.addColorStop(0.82, mixRgb(base, DEEP_NAVY, 0.34));
  bodyGrad.addColorStop(1, mixRgb(base, DEEP_NAVY, 0.56));
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  // 3. Multi-faceted 12-fold pavilion + crown facets
  const sectors = 12;
  const rOuter = r * 1.02;
  const rStar = r * 0.72;
  const rTable = r * 0.44;
  const sectorStep = (Math.PI * 2) / sectors;

  for (let i = 0; i < sectors; i++) {
    const a0 = i * sectorStep - Math.PI / 2;
    const aMid = a0 + sectorStep * 0.5;
    const a1 = a0 + sectorStep;

    const ox0 = cx + Math.cos(a0) * rOuter;
    const oy0 = cy + Math.sin(a0) * rOuter;
    const ox1 = cx + Math.cos(a1) * rOuter;
    const oy1 = cy + Math.sin(a1) * rOuter;
    const sx = cx + Math.cos(aMid) * rStar;
    const sy = cy + Math.sin(aMid) * rStar;
    const tx0 = cx + Math.cos(a0) * rTable;
    const ty0 = cy + Math.sin(a0) * rTable;
    const tx1 = cx + Math.cos(a1) * rTable;
    const ty1 = cy + Math.sin(a1) * rTable;

    // Directional illumination on each facet
    const facing = Math.cos(aMid) * lx + Math.sin(aMid) * ly;
    // Opposing internal caustic fire bounce
    const fireBounce = Math.max(0, -facing) * 0.38;

    // Outer bezel triangle facet
    ctx.beginPath();
    ctx.moveTo(ox0, oy0);
    ctx.lineTo(ox1, oy1);
    ctx.lineTo(sx, sy);
    ctx.closePath();
    if (facing > 0.25) {
      ctx.fillStyle = mixRgb(base, WHITE, 0.35 + facing * 0.45, 0.88);
    } else if (facing < -0.25) {
      ctx.fillStyle =
        i % 2 === 0
          ? mixRgb(base, WHITE, fireBounce, 0.65)
          : mixRgb(base, DEEP_NAVY, 0.45 + (-facing) * 0.25, 0.88);
    } else {
      ctx.fillStyle = i % 2 === 0 ? mixRgb(base, WHITE, 0.22, 0.72) : mixRgb(base, DEEP_NAVY, 0.28, 0.78);
    }
    ctx.fill();

    // Left kite wing
    const leftDot = Math.cos(a0 + sectorStep * 0.25) * lx + Math.sin(a0 + sectorStep * 0.25) * ly;
    ctx.beginPath();
    ctx.moveTo(ox0, oy0);
    ctx.lineTo(sx, sy);
    ctx.lineTo(tx0, ty0);
    ctx.closePath();
    ctx.fillStyle =
      leftDot >= 0
        ? mixRgb(base, WHITE, 0.16 + leftDot * 0.52, 0.78)
        : mixRgb(base, DEEP_NAVY, 0.22 + (-leftDot) * 0.36, 0.82);
    ctx.fill();

    // Right kite wing
    const rightDot = Math.cos(a0 + sectorStep * 0.75) * lx + Math.sin(a0 + sectorStep * 0.75) * ly;
    ctx.beginPath();
    ctx.moveTo(ox1, oy1);
    ctx.lineTo(tx1, ty1);
    ctx.lineTo(sx, sy);
    ctx.closePath();
    ctx.fillStyle =
      rightDot >= 0
        ? mixRgb(base, WHITE, 0.1 + rightDot * 0.42, 0.74)
        : mixRgb(base, DEEP_NAVY, 0.3 + (-rightDot) * 0.34, 0.84);
    ctx.fill();

    // Star facet connecting table edge to star point
    ctx.beginPath();
    ctx.moveTo(tx0, ty0);
    ctx.lineTo(sx, sy);
    ctx.lineTo(tx1, ty1);
    ctx.closePath();
    ctx.fillStyle =
      facing > 0
        ? mixRgb(base, WHITE, 0.42 + facing * 0.42, 0.85)
        : mixRgb(base, WHITE, 0.18 + fireBounce * 0.8, 0.55);
    ctx.fill();

    // Sharp facet ridge highlight lines
    if (r >= 6) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = Math.max(0.55, r * 0.032);
      ctx.beginPath();
      ctx.moveTo(tx0, ty0);
      ctx.lineTo(sx, sy);
      ctx.lineTo(tx1, ty1);
      ctx.moveTo(sx, sy);
      ctx.lineTo((ox0 + ox1) * 0.5, (oy0 + oy1) * 0.5);
      ctx.stroke();
    }
  }

  // 4. Center crystal table polygon (octagon/12-gon flat crown window)
  ctx.beginPath();
  for (let i = 0; i < sectors; i++) {
    const a = i * sectorStep - Math.PI / 2;
    const x = cx + Math.cos(a) * rTable;
    const y = cy + Math.sin(a) * rTable;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const tableGrad = ctx.createLinearGradient(
    cx + lx * rTable,
    cy + ly * rTable,
    cx - lx * rTable,
    cy - ly * rTable,
  );
  tableGrad.addColorStop(0, mixRgb(base, WHITE, 0.78, 0.92));
  tableGrad.addColorStop(0.5, mixRgb(base, WHITE, 0.36, 0.72));
  tableGrad.addColorStop(1, mixRgb(base, WHITE, 0.52, 0.82));
  ctx.fillStyle = tableGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = Math.max(0.65, r * 0.045);
  ctx.stroke();

  // 5. Crisp specular catchlights (glass fire)
  ctx.beginPath();
  ctx.ellipse(
    cx + lx * r * 0.34,
    cy + ly * r * 0.34,
    r * 0.16,
    r * 0.09,
    lightAngle + Math.PI / 2,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx - lx * r * 0.56, cy - ly * r * 0.56, Math.max(0.9, r * 0.085), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.fill();

  // Rim specular arc + crisp outer girdle contrast edge
  ctx.beginPath();
  ctx.arc(cx, cy, r - Math.max(0.45, r * 0.03), lightAngle - 0.85, lightAngle + 0.85);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.lineWidth = Math.max(0.7, r * 0.06);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, r - Math.max(0.35, r * 0.025), 0, Math.PI * 2);
  ctx.strokeStyle = mixRgb(base, DEEP_NAVY, 0.62, 0.72);
  ctx.lineWidth = Math.max(0.65, r * 0.05);
  ctx.stroke();

  ctx.restore();
}

export interface ViewportTransform {
  vx: number;
  vy: number;
  vw: number;
  vh: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  cssWidth: number;
  cssHeight: number;
}

export function computeViewportTransform(
  viewBox: { vx: number; vy: number; vw: number; vh: number },
  cssWidth: number,
  cssHeight: number,
): ViewportTransform {
  const safeW = Math.max(1, cssWidth);
  const safeH = Math.max(1, cssHeight);
  const scale = Math.min(safeW / viewBox.vw, safeH / viewBox.vh);
  const offsetX = (safeW - viewBox.vw * scale) / 2;
  const offsetY = (safeH - viewBox.vh * scale) / 2;
  return {
    vx: viewBox.vx,
    vy: viewBox.vy,
    vw: viewBox.vw,
    vh: viewBox.vh,
    scale,
    offsetX,
    offsetY,
    cssWidth: safeW,
    cssHeight: safeH,
  };
}

/**
 * Görünen tuval alanındaki taşları sprite önbelleği ve viewport culling ile çizer.
 */
export function renderStonesOnCanvas(
  ctx: CanvasRenderingContext2D,
  stones: PlacedStone[],
  displayMode: PreviewDisplayMode,
  transform: ViewportTransform,
  dpr: number,
  cache: CrystalSpriteCache,
  hoveredStoneId?: string | null,
): void {
  const { vx, vy, vw, vh, scale, offsetX, offsetY, cssWidth, cssHeight } = transform;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  const showCrystal = displayMode === 'realistic' || displayMode === 'both';
  const showTechnical = displayMode === 'technical';
  const showHoles = displayMode === 'holes' || displayMode === 'both';

  // Cull stones strictly outside current zoomed/panned viewport (with margin for max stone radius)
  let maxRadius = 6;
  for (let i = 0; i < stones.length; i++) {
    const r = Math.max(stones[i].stoneDiameter, stones[i].holeDiameter) / 2;
    if (r > maxRadius) maxRadius = r;
  }
  const marginMm = Math.max(8, maxRadius + 2);
  const minVisX = vx - marginMm;
  const maxVisX = vx + vw + marginMm;
  const minVisY = vy - marginMm;
  const maxVisY = vy + vh + marginMm;

  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    if (s.x < minVisX || s.x > maxVisX || s.y < minVisY || s.y > maxVisY) continue;

    const px = offsetX + (s.x - vx) * scale;
    const py = offsetY + (s.y - vy) * scale;
    const stoneR = (s.stoneDiameter / 2) * scale;
    const holeR = (s.holeDiameter / 2) * scale;

    if(s.form && s.form!=='round'){
      const {points}=profile(s.form,s.width!,s.height!);
      ctx.beginPath();
      for(const p of points) ctx.lineTo(px+p.x*scale,py+p.y*scale);
      ctx.closePath();
      if(showCrystal){
        ctx.save();
        ctx.clip();
        const sprite=cache.getCrystalSprite(s.colorHex,Math.max(8,stoneR*2*dpr));
        const side=stoneR/sprite.logicalRadiusRatio;
        ctx.drawImage(sprite.canvas,px-side/2,py-side/2,side,side);
        ctx.restore();
      }
      ctx.strokeStyle=s.colorHex;
      ctx.lineWidth=1;
      ctx.stroke();
      continue;
    }
    if (showCrystal && stoneR > 0.25) {
      const sprite = cache.getCrystalSprite(s.colorHex, Math.max(8, stoneR * 2 * dpr));
      const drawSize = stoneR / sprite.logicalRadiusRatio;
      if (displayMode === 'both') ctx.globalAlpha = 0.88;
      ctx.drawImage(sprite.canvas, px - drawSize / 2, py - drawSize / 2, drawSize, drawSize);
      if (displayMode === 'both') ctx.globalAlpha = 1;
    }

    if (showTechnical && stoneR > 0.25) {
      ctx.beginPath();
      ctx.arc(px, py, stoneR, 0, Math.PI * 2);
      ctx.fillStyle = `${s.colorHex}33`;
      ctx.fill();
      ctx.strokeStyle = s.colorHex;
      ctx.lineWidth = Math.max(0.8, Math.min(2, stoneR * 0.14));
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(px, py, stoneR * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.fill();
      ctx.strokeStyle = `${s.colorHex}88`;
      ctx.lineWidth = Math.max(0.5, Math.min(1.4, stoneR * 0.08));
      ctx.stroke();
    }

    if (showHoles && holeR > 0.25) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, holeR, 0, Math.PI * 2);
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = Math.max(0.9, Math.min(1.9, holeR * 0.12));
      if (displayMode === 'both') {
        ctx.setLineDash([Math.max(2, holeR * 0.35), Math.max(1.5, holeR * 0.25)]);
      }
      ctx.stroke();
      ctx.restore();

      if (displayMode === 'holes') {
        ctx.beginPath();
        ctx.arc(px, py, Math.max(1.1, Math.min(2.4, holeR * 0.14)), 0, Math.PI * 2);
        ctx.fillStyle = '#0f766e';
        ctx.fill();
      }
    }

    if (hoveredStoneId && s.id === hoveredStoneId) {
      const highlightR = Math.max(stoneR, holeR) + 2.5;
      ctx.beginPath();
      ctx.arc(px, py, highlightR, 0, Math.PI * 2);
      ctx.strokeStyle = '#c2410c';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawHoveredStoneRing(
  ctx: CanvasRenderingContext2D,
  stone: PlacedStone,
  transform: ViewportTransform,
  dpr: number,
): void {
  const { vx, vy, scale, offsetX, offsetY } = transform;
  const px = offsetX + (stone.x - vx) * scale;
  const py = offsetY + (stone.y - vy) * scale;
  const stoneR = (stone.stoneDiameter / 2) * scale;
  const holeR = (stone.holeDiameter / 2) * scale;
  const highlightR = Math.max(stoneR, holeR) + 2.5;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.beginPath();
  ctx.arc(px, py, highlightR, 0, Math.PI * 2);
  ctx.strokeStyle = '#c2410c';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

