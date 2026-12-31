import { orientedProfile } from './stone-profile.mjs';
import { cutColors } from './cut-colors.mjs';
/**
 * Experimental SVG with one path per cut hole. Coordinates and diameters
 * are millimetres. This function does not certify a design for production.
 */
export function exportCutSvg(stones, { margin = 1 } = {}) {
  if (!Array.isArray(stones) || stones.length === 0) throw new Error('En az bir taş gereklidir.');
  if (!Number.isFinite(margin) || margin < 0 || margin > 1e6) throw new Error('Geçersiz kenar boşluğu.');
  if (stones.some(s => !s || !Number.isFinite(s.x) || !Number.isFinite(s.y) ||
      !Number.isFinite(s.holeDiameter) || s.holeDiameter < 0.000002 ||
      Math.abs(s.x) > 1e8 || Math.abs(s.y) > 1e8 || s.holeDiameter > 1e8)) {
    throw new Error('Geçersiz taş konumu veya delik çapı.');
  }
  const scale = 1e6;
  const n = value => Number(value.toFixed(6)).toString();
  const holes=stones.map(s => ({x:Number(n(s.x)),y:Number(n(s.y)),r:Number(n(s.holeDiameter/2))}));
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for (const hole of holes) {
    minX=Math.min(minX,hole.x-hole.r-margin); minY=Math.min(minY,hole.y-hole.r-margin);
    maxX=Math.max(maxX,hole.x+hole.r+margin); maxY=Math.max(maxY,hole.y+hole.r+margin);
  }
  minX=Math.floor(minX*scale)/scale; minY=Math.floor(minY*scale)/scale;
  maxX=Math.ceil(maxX*scale)/scale; maxY=Math.ceil(maxY*scale)/scale;
  const width=maxX-minX, height=maxY-minY;
  const colors=cutColors(stones);
  const circles=holes.map((s,i) => {
    const stone=stones[i];
    const stroke=colors.size ? ` stroke="${colors.get(stone.holeDiameter).hex}"` : '';
    if (!stone.form || stone.form==='round') return `  <circle cx="${n(s.x)}" cy="${n(s.y)}" r="${n(s.r)}"${stroke}/>`;
    const {diameter,points}=orientedProfile(stone);
    if (Math.abs(diameter-stone.holeDiameter)>1e-7) throw new Error('Geçersiz profil çapı.');
    const path=points.map(p=>n(s.x+p.x)+','+n(s.y+p.y)).join(' ');
    return `  <polygon points="${path}"${stroke}/>`;
  }).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}mm" height="${n(height)}mm" viewBox="${n(minX)} ${n(minY)} ${n(width)} ${n(height)}">\n<g fill="none" stroke="#000" stroke-width="0.1">\n${circles}\n</g>\n</svg>\n`;
}
