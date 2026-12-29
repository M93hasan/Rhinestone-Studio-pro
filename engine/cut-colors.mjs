// Standard CAD indexed colours, ordered by increasing diameter, independent
// of placement order. A single-size job retains the default cut colour.
export function cutColors(stones) {
  const diameters=[...new Set(stones.map(s=>s.holeDiameter))].sort((a,b)=>a-b)
  const palette=[[1,'#ff0000'],[5,'#0000ff'],[3,'#00ff00'],[6,'#ff00ff'],[4,'#00ffff'],[2,'#ffff00']]
  const colors=new Map()
  if (diameters.length<2) return colors
  diameters.forEach((d,i)=>{
    if (i<palette.length) {
      const [aci,hex]=palette[i]
      colors.set(d,{aci,hex})
    } else {
      // Walk the ACI hue bands, skipping the six primaries above.
      const n=i-palette.length
      const aci=10+10*((n*7+1)%24)+1+Math.floor(n/24)%9
      const hue=Math.floor((aci-10)/10)
      const value=232-20*Math.floor(n/24)
      const channel=k=>Math.round(value-(value-40)*Math.max(0,Math.min(1,2-Math.abs((k+hue/4)%6-3)))).toString(16).padStart(2,'0')
      colors.set(d,{aci,hex:'#'+channel(0)+channel(4)+channel(2)})
    }
  })
  return colors
}
