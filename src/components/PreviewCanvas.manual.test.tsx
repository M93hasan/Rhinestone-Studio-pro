import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PreviewCanvas } from './PreviewCanvas';
import type { PlacementResult, ShapePreset, StoneSizeSpec } from '../types/studio';
const shape:ShapePreset={id:'square',name:'Kare',description:'',hasHoles:false,outer:[{x:0,y:0},{x:30,y:0},{x:30,y:30},{x:0,y:30}],holes:[],widthMm:30,heightMm:30};
const size:StoneSizeSpec={id:'a',ssCode:'A',label:'A',stoneDiameter:4,holeDiameter:4,colorHex:'#112233'};
const result:PlacementResult={stones:[{id:'a-1',x:6,y:6,sizeId:'a',ssCode:'A',stoneDiameter:4,holeDiameter:4,colorHex:'#112233'}],countsBySize:{a:1},totalStones:1,elapsedMs:0,isMockPreview:false};
afterEach(()=>vi.unstubAllGlobals());
describe('Önizlemede elle taş düzenleme',()=>{
 it('tuval tıklamalarını ekleme, taşıma ve silme işlemlerine dönüştürür',()=>{
  vi.stubGlobal('PointerEvent',MouseEvent);
  const edit=vi.fn();const view=render(<PreviewCanvas shape={shape} result={result} status="ready" errorMessage={null} displayMode="stones" zoom={1} pan={{x:0,y:0}} onChangeZoom={()=>{}} onChangePan={()=>{}} selectedSizes={[size]} onManualEdit={edit} undoEnabled={false} onUndoManualEdit={()=>{}} />);
  const svg=screen.getByRole('img',{name:/Kare şekli/});
  Object.defineProperty(svg,'getScreenCTM',{value:()=>({inverse:()=>({})})});
  Object.defineProperty(svg,'createSVGPoint',{value:()=>({x:0,y:0,matrixTransform(){return {x:this.x,y:this.y}}})});
  fireEvent.click(screen.getByRole('button',{name:'Tuvale taş ekle'}));
  fireEvent.pointerDown(svg,{button:0,clientX:12,clientY:14});
  expect(edit).toHaveBeenLastCalledWith({type:'add',point:{x:12,y:14},size});
  fireEvent.click(screen.getByRole('button',{name:'Taş taşı'}));
  const stone=view.container.querySelector('[data-stone-id="a-1"]')!;
  fireEvent.pointerDown(stone,{button:0,clientX:6,clientY:6});
  fireEvent.pointerDown(svg,{button:0,clientX:18,clientY:19});
  expect(edit).toHaveBeenLastCalledWith({type:'move',id:'a-1',point:{x:18,y:19}});
  fireEvent.click(screen.getByRole('button',{name:'Taş sil'}));
  fireEvent.pointerDown(stone,{button:0,clientX:6,clientY:6});
  expect(edit).toHaveBeenLastCalledWith({type:'remove',id:'a-1'});
 });
});
