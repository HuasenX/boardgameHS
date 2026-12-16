// Optional Chinese Civil War track. It is not a country: this avoids
// introducing new map adjacency, scoring, coups, or event targets.
const USSR=0, US=1

export function unclaimedChina(s){
  return s.civilWar===true && s.china===null && s.chinaPoints<3
}

// p is the party resolving the event, including an opponent's event
// triggered by a card being used for Operations.
export function blockedByChina(s,p,id){
  if(!unclaimedChina(s)) return false
  return (p===USSR && (id===31 || id===58)) || (p===US && id===35)
}

export function canPlaceChina(s,p){
  return p===USSR && unclaimedChina(s) && s.flags?.[94]!=='as'
}

export function placeChina(s,h){
  if(!canPlaceChina(s,USSR)) throw Error('当前不能向中国内战投入影响力')
  s.chinaPoints++
  h.log('中国内战 · 苏联累计投入 '+s.chinaPoints+' / 3 点影响力')
  if(s.chinaPoints===3){
    s.china=USSR
    s.chinaUp=true
    h.log('中国内战结束 · 苏联获得正面朝上的中国牌，可立即使用')
  }
}
