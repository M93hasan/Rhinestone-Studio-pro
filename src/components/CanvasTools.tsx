import {useEffect} from 'react';
import {measure} from '../services/forms';
import { Brush, Ruler, MousePointer2, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Eraser, Hand, PlusCircle, Redo2, Undo2 } from 'lucide-react';
import type { EditTool, Edit } from '../services/manualPlacement';
import type { PlacementSettings, StoneSizeSpec } from '../types/studio';

export interface CanvasToolProps {
  tool: EditTool;
  commit: (batch:Edit[])=>void;
  serial: ()=>number;
  select: (tool: EditTool) => void;
  size: StoneSizeSpec;
  catalog: StoneSizeSpec[];
  choose: (id: string) => void;
  settings: PlacementSettings;
  update: (patch: Partial<PlacementSettings>) => void;
  undo?: () => void;
  redo?: () => void;

  ready: boolean;
  open: boolean;
  message: string;
}

export function CanvasTools({tool, select, size, catalog, choose, settings, update, undo, redo, ready, open, message}: CanvasToolProps) {
  useEffect(()=>{
    function shortcut(e:KeyboardEvent){
      if(e.defaultPrevented || e.altKey || document.querySelector('[role="dialog"],dialog[open]') ||
        (e.target instanceof Element && e.target.closest('input,select,textarea,[contenteditable]'))) return;
      if(e.key==='Escape' && tool!=='select') select('pan');
      if(!ready || !(e.metaKey || e.ctrlKey)) return;
      const key=e.key.toLowerCase();
      if(key==='z'||key==='y'){
        e.preventDefault();
        if(key==='y'||e.shiftKey) redo?.(); else undo?.();
      }
    }
    window.addEventListener('keydown',shortcut);
    return ()=>window.removeEventListener('keydown',shortcut);
  },[tool,select,undo,redo,ready]);
  const gradient = settings.layoutMode === 'density-gradient';
  const mixed = settings.layoutMode === 'free-mix';
  const strength = Math.abs((settings.startDensity ?? 100) - (settings.endDensity ?? 20));
  return <div className="canvas-tools">
    <div role="group" aria-label="Elle taş düzenleme" className="canvas-row">
      <button aria-pressed={tool === 'pan'} onClick={() => select('pan')}><Hand/>Kaydır</button>
      <button aria-pressed={tool === 'select'} onClick={()=>select('select')}><MousePointer2/>Seç ve düzenle</button>
      <button aria-pressed={tool === 'add'} onClick={() => select('add')}><PlusCircle/>Taş ekle</button>
      <select aria-label="Elle eklenecek taş boyu" value={size.id}
        onChange={e => { choose(e.target.value); if(tool!=='brush') select('add'); }}>
        {catalog.map(s => <option key={s.id} value={s.id}>{s.ssCode} · {measure(s)}</option>)}
      </select>
      <button aria-pressed={tool === 'erase'} onClick={() => select('erase')}><Eraser/>Sil</button>
      {!open && <button aria-pressed={tool==='brush'} onClick={()=>select('brush')}><Brush/>Fırça</button>}
      <button aria-pressed={tool==='measure'} onClick={()=>select('measure')}><Ruler/>Ölç</button>
      <button disabled={!undo || !ready} aria-label="Taş düzenlemesini geri al" title="Geri al (Ctrl+Z)" onClick={undo}><Undo2/></button>
      <button disabled={!redo || !ready} aria-label="Taş düzenlemesini yinele" title="Yinele (Ctrl+Y)" onClick={redo}><Redo2/></button>
    </div>
    {!open && (gradient||mixed) && (tool==='pan'||tool==='gradient') && <div className="canvas-row">
      {gradient && <>
        <button aria-pressed={tool==='gradient'} onClick={()=>select(tool==='gradient'?'pan':'gradient')}>Geçiş çiz</button>
        <button onClick={()=>update({startDensity:settings.endDensity ?? 20,endDensity:settings.startDensity ?? 100})}>Ters çevir</button>
        {([['right','Sağa',ArrowRight],['left','Sola',ArrowLeft],['down','Aşağı',ArrowDown],['up','Yukarı',ArrowUp]] as const).map(([id,label,Icon]) =>
          <button key={id} title={label} aria-label={label + ' seyrelt'} aria-pressed={!settings.gradientAxis && (settings.gradientDirection ?? 'right') === id}
            onClick={() => update({gradientDirection:id,gradientAxis:undefined})}><Icon/></button>)}
        <label className="flex items-center gap-2">Geçiş
          <input type="range" aria-label="Seyreltme miktarı" className="w-24" min={0} max={100} step={5}
            value={strength} onChange={e => update((settings.startDensity ?? 100)<(settings.endDensity ?? 20)
              ? {startDensity:100-Number(e.target.value),endDensity:100}
              : {startDensity:100,endDensity:100-Number(e.target.value)})}/>
          %{strength}
        </label>
      </>}
      {mixed && <>
        <label className="flex items-center gap-2">Doğal dağınık
          <input type="range" className="w-24" min={0} max={100} step={5} value={settings.dispersion??0}
            onChange={e=>update({dispersion:Number(e.target.value)})}/> %{settings.dispersion??0}
        </label>
      </>}
      {mixed && <button aria-pressed={!!settings.spreadLarge} onClick={() => update({spreadLarge:!settings.spreadLarge})}>
        Büyük taşları dağıt
      </button>}

    </div>}
    {gradient && tool==='gradient' && <div className="canvas-hint">Geçişi çizmek için sürükle. Uçlardan yönü ve uzunluğu değiştir.</div>}
    {(tool==='add'||tool==='erase') && <div aria-live="polite" className="canvas-hint">
      {!ready ? 'Hesaplama tamamlanınca düzenleyebilirsin.' : message ||
        (tool === 'add' ? 'Boş bir noktaya dokun. Yeşil halka taşın sığdığını gösterir.' : 'Silmek istediğin taşın üzerine dokun.')}
    </div>}
  </div>;
}
