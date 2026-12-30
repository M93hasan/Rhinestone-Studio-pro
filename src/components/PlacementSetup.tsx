import {FormTabs} from './FormTabs';
import type {Form} from '../../engine/stone-profile.mjs';
import {measure} from '../services/forms';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, FileUp, FolderOpen } from 'lucide-react';
import { LAYOUT_MODES } from '../data/presets';
import type { LayoutModeId, PlacementSettings, ShapePreset, StoneSizeSpec } from '../types/studio';
import { BrandGemIcon, LayoutPatternIcon, ShapeThumbnail } from './icons/StudioIcons';
import { StoneCatalogEditor } from './StoneCatalogEditor';
import { ContourChoice } from './ContourChoice';

interface Props {
  shape?: ShapePreset;
  catalog: StoneSizeSpec[];
  settings: PlacementSettings;
  error: string | null;
  onAccount: ()=>void;
  onFile: (file:File)=>Promise<void>;
  onProject: (file:File)=>Promise<void>;
  onShape: (shape?:ShapePreset)=>void;
  onCancel?: ()=>void;
  onStart: (ids:string[], mode:LayoutModeId, catalog:StoneSizeSpec[], contour?:string)=>void;
}

export function PlacementSetup({shape,catalog,settings,error,onAccount,onFile,onProject,onShape,onCancel,onStart}:Props) {
  const [form,setForm]=useState<Form>('round');
  const [sizes,setSizes]=useState(catalog);
  const [ids,setIds]=useState<string[]>([]);
  const [primary,setPrimary]=useState<string>();
  const [mode,setMode]=useState<LayoutModeId>();
  const [contour,setContour]=useState(settings.contourSizeId);
  const [choosingMode,setChoosingMode]=useState(false);
  const [busy,setBusy]=useState(false);
  const upload=useRef<HTMLInputElement>(null);
  const project=useRef<HTMLInputElement>(null);
  const title=useRef<HTMLHeadingElement>(null);
  const step=!shape?0:choosingMode?2:1;
  const steps=['Dosya','Taşlar','Yerleşim'];
  const choices=LAYOUT_MODES.filter(m=>m.available && (!shape?.isOpen || m.id==='line' || m.id==='double-line' || m.id==='multi-line'));
  const mainId=primary && ids.includes(primary) ? primary : ids[0];
  const single=mode && ['grid','honeycomb','line','double-line','multi-line','wave-rows','zigzag-rows','contour','diagonal-rows','circular','spiral'].includes(mode);
  const canContour=!shape?.isOpen && mode!=='contour';
  useEffect(()=>{title.current?.focus();},[step]);
  async function read(file?:File, saved=false) {
    if (!file || busy) return;
    setBusy(true);
    try { await (saved ? onProject(file) : onFile(file)); }
    finally { setBusy(false); }
  }
  function back() {
    if (step===2) setChoosingMode(false);
    else {setMode(undefined);onShape();}
  }
  return <div className="setup-page">
    <header className="flex items-center justify-between border-b border-stone-200 bg-white px-5 py-3">
      <h1 className="flex items-center gap-2 font-semibold"><BrandGemIcon className="size-6 text-amber-700"/>Rhinestone Studio Pro</h1>
      <button onClick={onAccount} className="text-sm font-medium">Hesap</button>
    </header>
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:py-10">
      <ol className="mb-6 flex items-center justify-center gap-3 text-sm sm:gap-8">
        {steps.map((label,i)=><li key={label} aria-current={i===step?'step':undefined}
          className={'flex items-center gap-1.5 font-medium '+(i>step?'text-stone-500':'text-amber-800')}>
          <span className={'grid size-7 place-items-center rounded-full text-xs '+(i<=step?'bg-amber-700 text-white':'border border-stone-300')}>
            {i<step?<Check size={15}/>:i+1}</span>{label}
        </li>)}
      </ol>
      <div className="studio-panel p-5 sm:p-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 ref={title} tabIndex={-1} className="text-xl font-semibold tracking-tight outline-none sm:text-2xl">
            {['Çizimini içe aktar','Kullanacağın taşları seç','Yerleşim tipini seç'][step]}
          </h2>
          {shape && <div className="flex min-w-0 items-center gap-2 text-sm"><ShapeThumbnail shape={shape}/>
            <span className="truncate">{shape.name} · {shape.widthMm} × {shape.heightMm} mm</span></div>}
        </div>
        {!shape ? <>
          <input ref={upload} hidden type="file" aria-label="SVG veya DXF dosyası seç" accept=".svg,.dxf,image/svg+xml,application/dxf,image/vnd.dxf"
            onChange={e=>{void read(e.target.files?.[0]);e.target.value='';}}/>
          <button className="flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed border-amber-700/40 bg-amber-50/60 px-4 py-10 hover:bg-amber-50"
            disabled={busy} onClick={()=>upload.current?.click()} onDragOver={e=>e.preventDefault()}
            onDrop={e=>{e.preventDefault();void read(e.dataTransfer.files[0]);}}>
            <FileUp size={34} className="text-amber-700"/>
            <strong>{busy?'Dosya okunuyor…':'SVG / DXF yükle'}</strong>
            <span className="text-sm text-stone-600">Dosyanı buraya sürükle veya cihazından seç.</span>
          </button>
          <input ref={project} hidden type="file" accept=".rhinestone,application/json" aria-label="Proje dosyası seç"
            onChange={e=>{void read(e.target.files?.[0],true);e.target.value='';}}/>
          <button disabled={busy} className="my-4 flex items-center gap-2 text-sm font-semibold text-amber-800" onClick={()=>project.current?.click()}>
            <FolderOpen size={18}/>Kayıtlı proje aç (.rhinestone)
          </button>
        </> : step===1 ? <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>{ids.length} taş boyu seçili</span>
            <button className="font-semibold text-amber-800" onClick={()=>setIds(settings.selectedSizeIds)}>Kayıtlı seçimi kullan</button>
          </div>
          {ids.length>0 && <div className="mb-3 flex flex-wrap gap-2">{sizes.filter(s=>ids.includes(s.id)).map(s=>
            <button key={s.id} className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900" aria-label={s.ssCode+' seçimini kaldır'} onClick={()=>setIds(ids.filter(id=>id!==s.id))}>{s.ssCode} ×</button>)}</div>}
          <div className="@container"><FormTabs value={form} change={setForm} catalog={sizes} ids={ids}/></div>
          {form!=='round' && <p className="mb-3 text-xs text-stone-600">En × boy, milimetre. Kendi taşını ölçüp aşağıdan düzenleyebilirsin.</p>}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {sizes.filter(s=>(s.form??'round')===form).map(s=><label className="setup-choice" key={s.id}>
              <input type="checkbox" checked={ids.includes(s.id)} onChange={e=>setIds(e.target.checked?[...ids,s.id]:ids.filter(id=>id!==s.id))}/>
              <span className="size-3 shrink-0 rounded-full" style={{backgroundColor:s.colorHex}}/>
              <span className="min-w-0 break-words">{s.ssCode}<small className="block font-normal text-stone-600">{measure(s)}</small></span>
            </label>)}
          </div>
          <StoneCatalogEditor key={form} form={form} catalog={sizes} onSave={s=>{
            setSizes(sizes.some(t=>t.id===s.id)?sizes.map(t=>t.id===s.id?s:t):[...sizes,s]);
            if (!ids.includes(s.id)) setIds([...ids,s.id]);
          }}/>
        </> : <>
          <p className="mb-4 break-words text-sm text-stone-600">{sizes.filter(s=>ids.includes(s.id)).map(s=>s.ssCode).join(' · ')}</p>
          <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {choices.map(m=><button key={m.id} aria-pressed={m.id===mode} className="setup-choice" onClick={()=>setMode(m.id)}>
              <LayoutPatternIcon mode={m.id} className="size-9 shrink-0 text-amber-700"/>{m.name}
            </button>)}
          </div>
          {mode && <p className="mb-3 text-sm text-stone-600">{choices.find(m=>m.id===mode)?.description}</p>}
          {single && ids.length>1 && <label className="mb-3 flex items-center gap-3 text-sm font-semibold">
            Ana yerleşim taşı
            <select value={mainId} onChange={e=>setPrimary(e.target.value)} className="rounded-lg border border-stone-200 p-2">
              {sizes.filter(s=>ids.includes(s.id)).map(s=><option key={s.id} value={s.id}>{s.ssCode} · {measure(s)}</option>)}
            </select>
          </label>}
          {mode==='border-fill' ? <label className="flex items-center gap-3 text-sm font-semibold">Kenar sırası taşı
            <select className="rounded-lg border border-stone-200 p-2" value={contour ?? ids[0]} onChange={e=>setContour(e.target.value)}>
              {sizes.map(s=><option key={s.id} value={s.id}>{s.ssCode} · {measure(s)}</option>)}
            </select>
          </label> : canContour && <ContourChoice catalog={sizes} value={contour} onChange={setContour}/>}
        </>}
        {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
        {(shape || onCancel) && <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-stone-200 pt-4 text-sm font-semibold">
          {shape && <button className="flex items-center gap-1" onClick={back}><ArrowLeft size={16}/>Geri</button>}
          {onCancel && <button disabled={busy} onClick={onCancel}>Çalışmaya dön</button>}
          {shape && <button className="ml-auto flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-3 text-white disabled:opacity-40"
            disabled={!ids.length || (step===2 && !mode)}
            onClick={()=>step===1 ? setChoosingMode(true) : mode && onStart(single?[mainId,...ids.filter(id=>id!==mainId)]:ids,mode,sizes,canContour?contour:undefined)}>
            {step===1?'Yerleşim tipine geç':'Yerleşimi oluştur'}<ArrowRight size={16}/>
          </button>}
        </div>}
      </div>
    </main>
  </div>;
}
