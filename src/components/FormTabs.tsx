import {forms, profile,type Form} from '../../engine/stone-profile.mjs';
import type {StoneSizeSpec} from '../types/studio';

export function FormTabs({value,change,catalog,ids}:{value:Form;change:(f:Form)=>void;catalog:StoneSizeSpec[];ids:string[]}) {
  return <div role="group" aria-label="Taş biçimleri" className="mb-3 grid grid-cols-3 gap-1 @min-[540px]:grid-cols-6">
    {(Object.keys(forms) as Form[]).map(f=>{
      const count=catalog.filter(s=>(s.form??'round')===f && ids.includes(s.id)).length;
      return <button key={f} type="button" aria-pressed={value===f} className="flex flex-col items-center gap-1 rounded-lg border border-stone-200 py-2 text-xs hover:bg-amber-50 aria-pressed:border-amber-700 aria-pressed:bg-amber-50 aria-pressed:text-amber-800" onClick={()=>change(f)}>
        <svg width="20" height="20" viewBox="-6 -6 12 12" fill="currentColor" aria-hidden="true">{f==='round'?<circle r="5"/>:<polygon points={profile(f,f==='rectangle'||f==='oval'||f==='marquise'?6:10,10).points.map(p=>p.x+','+p.y).join(' ')}/>}</svg>
        <span>{forms[f]}{count>0?' ('+count+')':''}</span>
      </button>;
    })}
  </div>
}
