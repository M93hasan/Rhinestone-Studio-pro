// The 48 point Klasik Kalp preset from src/data/presets.ts.
export const reference={
  outer:Array.from({length:48},(_,i)=>{
    const t=i/48*Math.PI*2
    const y=-(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))
    return {x:+((16*Math.pow(Math.sin(t),3)+18)*2.1).toFixed(2),y:+((y+16)*2.1).toFixed(2)}
  }),
  sizes:[['SS10',2.8,3],['SS16',4,4.2],['SS20',4.8,5]].map(([id,stoneDiameter,holeDiameter])=>({id,stoneDiameter,holeDiameter})),
  gap:0.4,edgeGap:0,gapBasis:'hole',step:1.25,seed:1,density:100,ratios:{SS10:43,SS16:43,SS20:14}
}
