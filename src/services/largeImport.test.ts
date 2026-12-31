import {it,expect} from 'vitest';
import {importSvgShape} from './svgImport';
import {importDxfShape} from './dxfImport';

it('preserves physical extents across 2,000-vertex SVG and DXF rings',()=>{
  const points=Array.from({length:2000},(_,i)=>{
    const a=2*Math.PI*i/2000;
    return [(50+50*Math.cos(a)).toFixed(6),(30+30*Math.sin(a)).toFixed(6)];
  });
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="60mm" viewBox="0 0 100 60"><polygon points="${points.join(' ')}"/></svg>`;
  const dxf=['0','SECTION','2','HEADER','9','$INSUNITS','70','4','0','ENDSEC',
    '0','SECTION','2','ENTITIES','0','LWPOLYLINE','8','cut','90','2000','70','1',
    ...points.flatMap(([x,y])=>['10',x,'20',y]),'0','ENDSEC','0','EOF',''].join('\n');
  for (const shape of [importSvgShape(svg,'large.svg'),importDxfShape(dxf,'large.dxf')]){
    expect(shape.widthMm).toBeCloseTo(100,2);
    expect(shape.heightMm).toBeCloseTo(60,2);
  }
},20000);
