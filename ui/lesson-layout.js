// All coordinates are relative to the embedded table. Prefer a natural-width
// card on the nearest side. A second reading area (e.g. the price being paid)
// is kept clear by trying positions along its edges as well.
const clamp=(n,min,max)=>Math.max(min,Math.min(n,max))
const overlap=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*
  Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y))
export function placement(width,height,spot,other,measure){
  const margin=width<450||height<450?8:14,gap=17
  const {x,y,w,h}=spot,cx=x+w/2,cy=y+h/2
  const maxW=Math.min(348,width-2*margin),maxH=height-2*margin
  const candidates=[]
  for(const [side,space] of [['bottom',height-y-h],['top',y],['right',width-x-w],['left',x]]){
    const vertical=side==='top'||side==='bottom'
    const available=Math.floor(space-margin-gap)
    if(available<(vertical?76:205))continue
    const cardW=vertical?maxW:Math.min(available,maxW)
    const natural=measure(cardW)
    const cardH=Math.min(natural,vertical?available:maxH)
    const fixed={bottom:y+h+gap,top:y-cardH-gap,right:x+w+gap,left:x-cardW-gap}[side]
    const make=(i,j)=>vertical?{x:i,y:j,w:cardW,h:cardH}:{x:j,y:i,w:cardW,h:cardH}
    const mid=vertical?cx:cy,size=vertical?cardW:cardH
    const end=(vertical?width:height)-size-margin
    const aligned=[mid-size/2],distances=[fixed]
    if(other){
      const {x:a,y:b,w:c,h:d}=other
      aligned.push(...vertical?[a-cardW-8,a+c+8]:[b-cardH-8,b+d+8])
      distances.push(...vertical?[b-cardH-8,b+d+8]:[a-cardW-8,a+c+8])
    }
    for(const line of aligned)for(const depth of distances){
      const at=clamp(line,margin,end)
      const box=make(at,depth)
      if(box.x<margin||box.y<margin||box.x+cardW>width-margin+.1||box.y+cardH>height-margin+.1)continue
      if((side==='top'||side==='left')?depth>fixed:depth<fixed)continue
      const arrow=clamp(mid-at,18,size-18)
      const offset=Math.abs(mid-at-arrow)
      const penalty=other?overlap(box,other)/Math.max(1,Math.min(other.w*other.h,cardH*cardW)):0
      // A full-height explanation must win over a cropped one, even when
      // the only alternative overlaps part of the secondary context.
      const cost=(natural>cardH?10000:0)+(natural-cardH)*25+(maxW-cardW)*.85+Math.abs(depth-fixed)*1.4+
        Math.abs(mid-at-size/2)*.35+offset*2+penalty*3000+(vertical?0:10)
      candidates.push({...box,side,arrow,pointer:offset<16&&depth===fixed,cost})
    }
  }
  candidates.sort((a,b)=>a.cost-b.cost)
  return candidates[0]||null
}
