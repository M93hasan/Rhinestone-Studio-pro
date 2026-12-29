// Profiles use a unit bounding box. One outline drives preview, area and laser paths.
export const forms = {
  round:'Yuvarlak', square:'Kare', triangle:'Üçgen', oval:'Oval', rectangle:'Dikdörtgen',
  diamond:'Baklava', hexagon:'Altıgen', octagon:'Sekizgen', pear:'Damla', marquise:'Mekik', heart:'Kalp', star:'Yıldız'
};
const ring=(n,fn)=>Array.from({length:n},(_,i)=>fn(i*2*Math.PI/n,i));
const regular=(n,offset=0)=>ring(n,t=>[Math.sin(t+offset),-Math.cos(t+offset)]);
const box=[[-1,-1],[1,-1],[1,1],[-1,1]];
const outlines={
  square:box, rectangle:box, triangle:regular(3), diamond:regular(4), hexagon:regular(6),
  octagon:regular(8,Math.PI/8), oval:regular(64),
  pear:ring(64,t=>[Math.sin(t)*(1-.55*Math.cos(t)),-Math.cos(t)]),
  marquise:ring(64,t=>[Math.sin(t)*Math.abs(Math.sin(t)),-Math.cos(t)]),
  heart:ring(64,t=>[16*Math.sin(t)**3,-13*Math.cos(t)+5*Math.cos(2*t)+2*Math.cos(3*t)+Math.cos(4*t)]),
  star:ring(10,(t,i)=>[Math.sin(t)*(i%2?.48:1),-Math.cos(t)*(i%2?.48:1)])
};
for(const [key,points] of Object.entries(outlines)){
  const axes=[0,1].map(i=>points.map(p=>p[i]));
  const min=axes.map(a=>Math.min(...a)),max=axes.map(a=>Math.max(...a));
  outlines[key]=points.map(p=>p.map((v,i)=>(v-min[i])/(max[i]-min[i])-.5));
}
export function profile(form,width,height){
  if(!Object.hasOwn(outlines,form)||![width,height].every(x=>Number.isFinite(x)&&x>=.1&&x<=100)) throw new Error('Geçersiz taş biçimi veya ölçüsü.');
  const points=outlines[form].map(([x,y])=>({x:x*width,y:y*height}));
  const diameter=2*Math.max(...points.map(p=>Math.hypot(p.x,p.y)));
  const area=Math.abs(points.reduce((sum,p,i)=>{
    const q=points[(i+1)%points.length];
    return sum+p.x*q.y-p.y*q.x;
  },0))/2;
  return {points,diameter,area};
}

// Canvas and DXF both use design coordinates (positive y down) until DXF export flips y.
export function orientedProfile(stone) {
  const {form,width,height,angle=0}=stone;
  if(!Number.isFinite(angle)) throw new Error('Geçersiz taş açısı.');
  const base=profile(form,width,height);
  if(!angle) return base;
  const radians=(angle%360)*Math.PI/180,c=Math.cos(radians),s=Math.sin(radians);
  return {...base,points:base.points.map(p=>({x:c*p.x-s*p.y,y:s*p.x+c*p.y}))};
}
