import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exportCutSvg} from './svg-export.mjs';

test('exports exact hole radii and millimetre viewbox without clipping negative coordinates',()=>{
  const svg=exportCutSvg([{x:-4,y:3,holeDiameter:5.2},{x:5,y:4,holeDiameter:2}],{margin:1});
  const [, minX,minY,width,height] = svg.match(/viewBox="([^ ]+) ([^ ]+) ([^ ]+) ([^"]+)"/).map(Number);
  assert(minX<=-7.6 && minY<=-0.6 && minX+width>=7 && minY+height>=6.6);
  assert.match(svg,/width="14.6mm"/);
  assert.match(svg,/<circle cx="-4" cy="3" r="2.6"\/>/);
  assert.match(svg,/<circle cx="5" cy="4" r="1"\/>/);
  assert.equal((svg.match(/<circle /g) ?? []).length,2);
});
test('uses hole diameter rather than physical stone diameter',()=>{
  const svg=exportCutSvg([{x:0,y:0,holeDiameter:5.2,stoneDiameter:4.8}],{margin:0});
  assert.match(svg,/<circle cx="0" cy="0" r="2.6"\/>/);
  assert.match(svg,/width="5.2mm" height="5.2mm"/);
});
test('rejects empty, non-finite, tiny, and invalid values',()=>{
  assert.throws(()=>exportCutSvg([]));
  assert.throws(()=>exportCutSvg([{x:NaN,y:0,holeDiameter:2}]));
  assert.throws(()=>exportCutSvg([{x:0,y:0,holeDiameter:0}]));
  assert.throws(()=>exportCutSvg([{x:0,y:0,holeDiameter:2}],{margin:-1}));
});
