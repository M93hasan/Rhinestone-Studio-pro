import {forms,profile,type Form} from '../../engine/stone-profile.mjs';
import { useState, useRef, useImperativeHandle } from 'react';
import type { StoneSizeSpec } from '../types/studio';

type Props = { form:Form; ref?: React.Ref<{ edit: (id: string) => void }>; catalog: StoneSizeSpec[]; onSave: (stone: StoneSizeSpec) => boolean | void };

export function StoneCatalogEditor({ form, catalog, onSave, ref }: Props) {
  const [selected, setSelected] = useState('new');
  const [name, setName] = useState('');
  const [height,setHeight]=useState('');
  const [color, setColor] = useState('#7c3aed');
  const shaped=form!=='round';
  const fixed=['square','triangle','hexagon','octagon','star','heart'].includes(form);
  const [hole, setHole] = useState('');
  const [stone, setStone] = useState('');
  const panel = useRef<HTMLDetailsElement>(null);
  const diameter = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState('');
  useImperativeHandle(ref, () => ({ edit(id) {
    select(id);
    if (panel.current) panel.current.open = true;
    diameter.current?.focus();
    diameter.current?.select();
  } }));
  const [error, setError] = useState('');

  function select(id: string) {
    const item = catalog.find((entry) => entry.id === id);
    setHole(item && item.holeDiameter!==item.stoneDiameter ? String(item.holeDiameter) : '');
    setSelected(id); setName(item?.ssCode ?? ''); setStone(item ? String(item.width??item.stoneDiameter) : ''); setHeight(String(item?.height??'')); setColor(item?.colorHex ?? '#7c3aed'); setNotice(''); setError('');
  }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const actual = Number(stone), cleanName = name.trim();
    if (!cleanName || cleanName.length > 40 || !Number.isFinite(actual) || actual < 0.1 || actual > 100) {
      setError('Taş adı ve 0,1–100 mm arasında bir ölçü girin.'); return;
    }
    if (selected === 'new' && catalog.length >= 150) { setError('En fazla 150 taş boyu eklenebilir.'); return; }
    const previous = catalog.find((item) => item.id === selected);
    const h=fixed ? +(actual*(form==='triangle'?Math.sqrt(3)/2:form==='hexagon'?2/Math.sqrt(3):1)).toFixed(2) : Number(height);
    if(shaped && (!Number.isFinite(h)||h<.1||h>100)){setError('Boy 0,1–100 mm aralığında olmalı.');return;}
    const d=shaped?profile(form,actual,h).diameter:actual;
    if(d>100){setError('Taşı çevreleyen daire 100 mm ölçüsünü aşıyor.');return;}
    const cut = shaped || !hole ? d : Number(hole);
    if (!Number.isFinite(cut) || cut<0.1 || cut>100) return setError('Delik çapı 0,1–100 mm olmalı.');
    const applied = onSave({ ...(shaped?{form,width:actual,height:h}:{}), id: previous?.id ?? `custom-${crypto.randomUUID()}`, ssCode: cleanName, label: previous?.label ?? 'Özel', colorHex: color, stoneDiameter: d, holeDiameter: cut });
    if (applied === false) return;
    if (!previous) select('new'); else setError('');
    setNotice(cleanName + ' · ' + actual + (shaped?' × '+h:'') + ' mm uygulandı.');
  }

  return <details ref={panel} className="mt-3 rounded-xl border border-[var(--studio-border)] p-3">
    <summary className="cursor-pointer text-sm font-semibold">{forms[form]} taş düzenle / ekle</summary>
    <form onSubmit={submit} className="mt-3 flex flex-col gap-2 text-xs">
      <label>Taş boyu<select aria-label="Düzenlenecek taş boyu" value={selected} onChange={(e) => select(e.target.value)} className="mt-1 w-full rounded border border-[var(--studio-border)] bg-[var(--studio-surface)] p-2"><option value="new">Yeni taş ekle</option>{catalog.filter(item=>(item.form??'round')===form).map((item) => <option key={item.id} value={item.id}>{item.ssCode}</option>)}</select></label>
      <label>Taş adı<input aria-label="Taş adı" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded border border-[var(--studio-border)] bg-[var(--studio-surface)] p-2" /></label>
      <label>{shaped?'En (mm)':'Gerçek taş çapı (mm)'}<input ref={diameter} type="number" min="0.1" max="100" step="0.01" required value={stone} onChange={(e) => { setStone(e.target.value); setNotice(''); }} className="mt-1 w-full rounded border border-[var(--studio-border)] bg-[var(--studio-surface)] p-2" /></label>
      {!shaped && <label>Delik çapı (mm)<input type="number" min="0.1" max="100" step="0.01" placeholder={stone || 'Taş çapı'} value={hole} onChange={e=>setHole(e.target.value)} className="mt-1 w-full rounded border border-stone-200 p-2" /></label>}
      {shaped && !fixed && <label>Boy (mm)<input className="mt-1 w-full rounded border border-stone-200 p-2" type="number" min="0.1" max="100" step="0.01" required value={height} onChange={e=>setHeight(e.target.value)}/></label>}
      <label className="flex items-center justify-between gap-2">Taş rengi<input aria-label="Taş rengi" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-14 cursor-pointer rounded border border-[var(--studio-border)] bg-[var(--studio-surface)] p-0.5" /></label>
      {notice && <p aria-live="polite" className="text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="text-[var(--studio-danger)]">{error}</p>}
      <button type="submit" className="studio-interactive rounded border border-[var(--studio-border)] p-2 font-semibold">{selected === 'new' ? 'Kataloğa ekle' : 'Ölçüleri kaydet'}</button>
      <p className="text-[var(--studio-muted)]">{shaped?'Ölçüler en × boy olarak gösterilir. '+(fixed?'Boy otomatik hesaplanır.':''):'SS çapları üreticiye göre değişebilir.'} Kesimden önce ölçüleri kontrol et.</p>
    </form>
  </details>;
}
