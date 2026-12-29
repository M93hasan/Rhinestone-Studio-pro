import {forms,profile,type Form,type ProfileSpec} from '../../engine/stone-profile.mjs';
import type {StoneSizeSpec} from '../types/studio';
export const measure=(s:ProfileSpec & {stoneDiameter:number})=>s.width && s.height ? `${s.width} × ${s.height} mm` : `Ø ${s.stoneDiameter} mm`;
export const proportions:Partial<Record<Form,number>>={triangle:Math.sqrt(3)/2,hexagon:2/Math.sqrt(3),oval:1.5,rectangle:2,diamond:1.5,pear:1.5,marquise:2};
export const formSizes:StoneSizeSpec[]=(Object.keys(forms) as Form[]).filter(f=>f!=='round').flatMap((form,i)=>
  [2,3,4,5,6].map(width=>{
    const height=+(width*(proportions[form]??1)).toFixed(2);
    const {diameter}=profile(form,width,height);
    return {form,width,height,id:`form-${form}-${width}`,ssCode:forms[form]+' '+width,label:'Özel ölçü',
      stoneDiameter:diameter,holeDiameter:diameter,colorHex:['#0f766e','#c2410c','#7c3aed','#be123c','#0369a1'][(i+width)%5]};
  }));
export function validProfile(s:ProfileSpec & {stoneDiameter:number}){
  if(s.form===undefined||s.form==='round') return s.width===undefined&&s.height===undefined;
  try {return Math.abs(profile(s.form,s.width!,s.height!).diameter-s.stoneDiameter)<1e-7;}
  catch{return false;}
}

export function stoneArea(s:ProfileSpec & {stoneDiameter:number}){
  return s.form && s.form!=='round'?profile(s.form,s.width!,s.height!).area:Math.PI*(s.stoneDiameter/2)**2;
}
