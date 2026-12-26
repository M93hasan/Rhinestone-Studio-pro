export interface CutHole { x:number; y:number; holeDiameter:number }
/** Returns experimental SVG using millimetres; not a production safety check. */
export function exportCutSvg(stones:CutHole[], options?:{margin?:number}):string;
