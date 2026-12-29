export type Form='round'|'square'|'triangle'|'oval'|'rectangle'|'diamond'|'hexagon'|'octagon'|'pear'|'marquise'|'heart'|'star';
export const forms: Record<Form,string>;
export interface ProfileSpec {form?:Form; width?:number; height?:number}
export function profile(form:Form,width:number,height:number):{points:{x:number;y:number}[];diameter:number;area:number};
export function orientedProfile(stone:ProfileSpec & {angle?:number}):ReturnType<typeof profile>;
