import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Eraser, Hand, PlusCircle, Redo2, Shuffle, Undo2 } from 'lucide-react';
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
  next: () => void;
  ready: boolean;
  open: boolean;
  message: string;
}

export function CanvasTools({tool, select, size, catalog, choose, settings, update, undo, redo, next, ready, open, message}: CanvasToolProps) {
  const gradient = settings.layoutMode === 'density-gradient';
  const mixed = settings.layoutMode === 'free-mix';
  const strength = Math.abs((settings.startDensity ?? 100) - (settings.endDensity ?? 20));
  return <div className="canvas-tools">
    <div role="group" aria-label="Elle taş düzenleme" className="canvas-row">
      <button aria-pressed={tool === 'pan'} onClick={() => select('pan')}><Hand/>Kaydır</button>
      <button aria-pressed={tool === 'select'} onClick={()=>select('select')}>Seç ve düzenle</button>
      <button aria-pressed={tool === 'add'} onClick={() => select('add')}><PlusCircle/>Taş ekle</button>
      <select aria-label="Elle eklenecek taş boyu" value={size.id}
        onChange={e => { choose(e.target.value); select('add'); }}>
        {catalog.map(s => <option key={s.id} value={s.id}>{s.ssCode} · {s.stoneDiameter} mm</option>)}
      </select>
      <button aria-pressed={tool === 'erase'} onClick={() => select('erase')}><Eraser/>Sil</button>
      <button disabled={!undo || !ready} aria-label="Taş düzenlemesini geri al" title="Geri al" onClick={undo}><Undo2/></button>
      <button disabled={!redo || !ready} aria-label="Taş düzenlemesini yinele" title="Yinele" onClick={redo}><Redo2/></button>
    </div>
    {!open && <div className="canvas-row">
      <button aria-pressed={gradient} onClick={() => update(gradient ? {layoutMode:'free-mix'} :
        {layoutMode:'density-gradient', startDensity:settings.startDensity ?? 100, endDensity:settings.endDensity ?? 20, density:100})}>
        <span className="fade-sample"/>Yoğun → Seyrek
      </button>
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
        <button aria-pressed={!!settings.dispersion} onClick={()=>update({dispersion:settings.dispersion?0:60})}>Doğal dağınık</button>
        {settings.dispersion!==undefined && <label className="flex items-center gap-2">Dağınıklık
          <input type="range" className="w-24" min={0} max={100} step={5} value={settings.dispersion}
            onChange={e=>update({dispersion:Number(e.target.value)})}/> %{settings.dispersion}
        </label>}
      </>}
      {mixed && <button aria-pressed={!!settings.spreadLarge} onClick={() => update({spreadLarge:!settings.spreadLarge})}>
        Büyük taşları dağıt
      </button>}
      {(mixed || gradient) && <button onClick={next} title="Aynı ayarlarla farklı bir dizilim oluştur"><Shuffle/>Yeni desen</button>}
    </div>}
    {gradient && tool==='gradient' && <div className="canvas-hint">Geçişi çizmek için sürükle. Uçlardan yönü ve uzunluğu değiştir.</div>}
    {tool !== 'select' && tool !== 'pan' && tool !== 'gradient' && <div aria-live="polite" className="canvas-hint">
      {!ready ? 'Hesaplama tamamlanınca düzenleyebilirsin.' : message ||
        (tool === 'add' ? 'Boş bir noktaya dokun. Yeşil halka taşın sığdığını gösterir.' : 'Silmek istediğin taşın üzerine dokun.')}
    </div>}
  </div>;
}
