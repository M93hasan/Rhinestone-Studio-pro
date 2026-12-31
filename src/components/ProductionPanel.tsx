import { useMemo, useState } from 'react';
import { pairOrder, type ShoeGrade } from '../services/production';
import { CostPanel } from './CostPanel';
import { loadCostConfig, saveCostConfig } from '../services/costCalculator';
import type { PlacedStone, StoneSizeSpec } from '../types/studio';
import type { CutFormat } from '../services/localDownload';

export type GradeExport = (format:CutFormat, grade:ShoeGrade)=>void;
const field='w-24 rounded border p-1 text-right';
export function ProductionPanel({sizes,stones,width,exportGrade}:{
  sizes:StoneSizeSpec[];stones:PlacedStone[];width:number;exportGrade?:GradeExport;
}) {
  const [open,setOpen]=useState(false);
  const [config,setConfig]=useState(loadCostConfig);
  const [size,setSize]=useState('');
  const [target,setTarget]=useState('');
  const [format,setFormat]=useState<CutFormat>('dxf');
  const [mirror,setMirror]=useState(false);
  const order=useMemo(()=>open ? pairOrder(sizes,stones,config) : null,[open,sizes,stones,config]);
  return <details onToggle={e=>setOpen(e.currentTarget.open)} className="space-y-2 text-xs">
    <summary className="cursor-pointer font-semibold">Ayakkabı üretimi ve taş maliyeti</summary>
    {order && <>
    <p>Bir desen tek ayakkabıdır. Sipariş adedini çift olarak girin.</p>
    <CostPanel sizes={sizes} countsBySize={order.counts} config={config}
      onChangeConfig={next=>{setConfig(next);saveCostConfig(next);}}/>
    {order.summary.rows.map(r=><p key={r.sizeId}>{r.ssCode} · Çiftte {r.stonesPerUnit} · Siparişte {r.totalBaseStones} + {r.totalWithWastage-r.totalBaseStones} fire</p>)}
    {order.complete ? <p>Çift başına {order.pairCost.toLocaleString('tr-TR',{style:'currency',currency:config.currency})}</p>
      : <p>Eksik fiyatlar sıfır sayıldı. Maliyet için tüm fiyatları girin.</p>}
    <hr/>
    <p>Numara serisi için her kalıbın ölçüsünü girin. Taş ve delik çapları sabit kalır.</p>
    <label className="flex justify-between">Ayakkabı numarası<input type="number" className={field} min="1"
      step="0.5" value={size} onChange={e=>setSize(e.target.value)}/></label>
    <label className="flex justify-between">Kalıp eni (mm)<input type="number" className={field}
      placeholder={String(width)} value={target} onChange={e=>setTarget(e.target.value)}/></label>
    <div className="flex justify-between">
      <label><input type="checkbox" checked={mirror} onChange={e=>setMirror(e.target.checked)}/> Aynalı tek</label>
      <select aria-label="Seri biçimi" value={format} onChange={e=>setFormat(e.target.value==='svg'?'svg':'dxf')}>
        <option value="dxf">DXF</option><option value="svg">SVG</option>
      </select>
      <button type="button" className="rounded border px-2 disabled:opacity-50"
        disabled={!exportGrade || !(Number(size)>0) || !(Number(target)>0)}
        onClick={e=>{if(e.detail<2) exportGrade?.(format,{size:Number(size),widthMm:Number(target),mirror})}}>
        Tek indir</button>
    </div>
    <p>Her tek ayrı bir indirme hakkı kullanır.</p>
    </>}
  </details>;
}
