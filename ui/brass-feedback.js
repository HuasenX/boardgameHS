import {cities,edges,names,income} from '../games/brass-data.mjs'
import {colors} from './brass-board.js'

const place=slot=>cities[slot.split(':')[0]].name
const path=id=>[edges[id].a,edges[id].b,edges[id].c].filter(Boolean).map(id=>cities[id].name).join('—')
const resources={coal:'煤',iron:'铁',beer:'啤酒'}
const delta=(label,a,b,unit='')=>label+' '+unit+a+' → '+unit+b

// Historical locations and quantities come from the move itself. The board
// may have been overbuilt or cleared in a later era by the time it is viewed.
export function describeBrass(r,room){
  const me=room.seat,who=i=>i===me?'你':(i+1)+' 号'
  const era=r.era==='canal'?'运河':'铁路'
  const context=era+' '+r.round+' 轮 · '+(r.kind==='liquidate'?'补款':'行动 '+r.action)
  const action=room.logs.slice(r.from,r.until)
  const settlement=room.logs.slice(r.until,r.end)
  const site=r.slot&&place(r.slot)+' · '+names[r.type]+' '+r.level+' 级'
  const merchant=r.merchant!=null&&cities[room.view.merchants[r.merchant].city].name
  const title={
    build:(action.some(s=>s.includes('覆盖'))?'覆盖建造 · ':'建造 · ')+site,
    network:(r.edges?.length===2?'双铁路':era)+' · '+r.edges?.map(path).join('、'),
    develop:'研发 · '+r.types?.map(k=>names[k]).join('、'),
    sell:'出售 · '+site+' → '+merchant, liquidate:'变卖 · '+site,
    scout:'探查 · 弃三换二',loan:'贷款 · 收到 £30',done:'结束连续出售',pass:'跳过本次行动'
  }[r.kind]||'完成行动'
  const focus=[],effects=[]
  for(const [slot,owner,qty] of r.borrowed||[]){
    if(owner!==me)continue
    const type=r.resources?.find(row=>row[0]===slot)?.[3]
    focus.push('使用了你在'+place(slot)+'的 '+qty+' '+(resources[type]||'资源'))
  }
  if(r.replaced===me)focus.push('你在'+place(r.slot)+'的'+names[r.type]+'被覆盖，已得收入和分数保留')
  const paid=action.find(s=>s.includes(' · 弃牌 '))
  const changes=[]
  for(const [i,a,b,x,y,v,w] of r.changes||[]){
    const parts=[]
    if(a!==b)parts.push(delta('现金',a,b,'£'))
    if(x!==y)parts.push(income(x)===income(y)?delta('收入轨',x,y)+' 格':delta('收入',income(x),income(y),'£'))
    if(v!==w)parts.push(delta('得分',v,w))
    if(!parts.length)continue
    const line=(i===r.actor?'':who(i)+' · ')+parts.join('，')
    if(i===me&&i!==r.actor)focus.push(line)
    else changes.push(line)
  }
  const costs=[paid?.split(' · ')[1],r.cost?'支出 £'+r.cost:''].filter(Boolean)
  if(costs.length)effects.push(costs.join(' · '))
  effects.push(...changes)
  const supplies=(r.resources||[]).map(([slot,a,b,type])=>delta(place(slot)+resources[type],a,b))
  if(r.merchantBeer)supplies.push(merchant+'商人啤酒 1 → 0')
  for(const [type,a,b] of r.market||[])supplies.push(delta('市场'+resources[type],a,b))
  if(supplies.length)effects.push(supplies.join('，'))
  if(r.kind==='scout')effects.push('获得万能地点牌和万能产业牌各 1 张')
  if(r.kind==='done')effects.push('本次出售结束，不再弃牌')
  for(const line of action){
    if(/翻面|向市场出售|商人奖励|覆盖/.test(line)){
      if(line.startsWith((me+1)+' 号 · ')&&me!==r.actor)focus.push(line.replace(/^\d+ 号 · /,'你的'))
      else effects.push(line.replace(new RegExp('^'+(r.actor+1)+' 号 · '),''))
    }
  }
  for(const line of settlement)if(line.includes('无法补足'))effects.push(line)
  if(r.order){
    const closing=settlement.find(s=>s.includes('轮结账'))
    const mine=closing?.split(' · ')[1]?.split(' / ')[me]
    effects.push('轮末 · '+(mine?mine.replace(/^\d+ 号/,'你')+' · ':'')+'下轮 '+r.order.map(who).join(' → '))
  }
  if(settlement.some(s=>s.includes('结算 · ')))effects.push(era+'时代结束 · 请查看计分明细')
  return {title,context,effects,focus,color:colors[r.actor],
    target:Boolean(r.slot||r.edges?.length||r.resources?.length||r.merchant!=null)}
}
