import {breakdown, regionNames} from '../games/ts-map.mjs'

const sides = ['苏联', '美国']
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c])

function player(room, i) {
  const v = room.view
  return `<div class="ts-player ts-f${i}">
    <div><b>${sides[i]}${room.seat===i?' · 我':''}</b><strong>${esc(room.players[i])}</strong></div>
    <span>手牌 ${v.handSizes[i]}　军 ${v.mil[i]}</span>
  </div>`
}

const rewards = [
  ['2/1', '先到 2 VP，后到 1 VP'],
  ['再试', '领先方每回合可尝试两次'],
  ['2/0', '先到 2 VP，后到 0 VP'],
  ['后选', '领先方看过对方头条后再选牌'],
  ['3/1', '先到 3 VP，后到 1 VP'],
  ['弃牌', '领先方在回合结束时可弃一张非计分留牌'],
  ['4/2', '先到 4 VP，后到 2 VP'],
  ['2/0', '先到 2 VP，后到 0 VP。领先方可多进行一个行动轮']
]
const bonus = {2:'额外尝试',4:'后选头条',6:'弃留牌'}
const costs = [2,2,2,2,3,3,3,4]
const dice = [3,4,3,4,3,4,3,2]

function race(v) {
  const stages = rewards.map(([short, full], index)=>{
    const n = index+1
    const markers = sides.map((_,i)=>v.space[i]===n
      ? `<i class="ts-f${i}" aria-hidden="true">${i?'美':'苏'}</i>` : '').join('')
    const tooltip = '第 '+n+' 格，至少 '+costs[index]+' 行动点，掷骰 1 至 '+dice[index]+' 成功。'+full
    const reward = bonus[n] ? `<span class="tst-long">${bonus[n]}</span><span class="tst-short">${short}</span>` : short
    return `<li title="${tooltip}" aria-label="${tooltip}">
      <b>${n}${markers}</b>
      <span>${reward}${n===8?'<em>＋</em>':''}</span>
    </li>`
  }).join('')
  const tries = sides.map((name,i)=>{
    const at = v.space[i], used = v.spaceAttempts[i]
    const limit = at>=2 && v.space[1-i]<2 ? 2 : 1
    const status = at===8 ? '已完成' : used+'/'+Math.max(limit,used)+' 次'
    return `<span class="ts-f${i}" aria-label="${name}在第 ${at} 格，本回合尝试 ${used} 次">${name[0]} ${status}</span>`
  }).join('')
  return `<section class="tst-space" id="ts-race" hidden aria-label="太空竞赛">
    <div class="tst-legend">
      <strong>太空竞赛</strong><small>先到 / 后到 VP</small>
      <div title="本回合已尝试次数与上限">${tries}</div>
    </div>
    <ol>${stages}</ol>
  </section>`
}

function restrictions(level) {
  const zones = ['', '', '欧洲、亚洲、中东', '欧洲、亚洲', '欧洲', '无地区限制']
  return `<span class="tst-zones ts-d${level}" title="政变与调整阵营禁区">
    ${level===1 ? '<strong>核战爆发</strong><span>当前行动方落败</span>' :
      '<span>'+(level<5?'禁区 · ':'')+zones[level]+'</span>'}
  </span>`
}

export function tracks(room) {
  const v = room.view
  const [red,blue]=v.roundLimits
  const total=Math.max(v.ar,red,blue)
  const rounds='本回合苏联 '+red+' 轮，美国 '+blue+' 轮'
  const phase = room.status==='finished'?'终局':v.phase==='headline'?'头条':
    v.phase==='action'?'行动轮 '+v.ar+' / '+total:v.phase==='end'?'回合结算':'初始部署'
  const leader = v.vp ? sides[Number(v.vp>0)]+' '+Math.abs(v.vp) : '平局'
  const position = Math.max(0,Math.min(100,50+v.vp*2.5))
  return `<div class="ts-tracks">
    <section class="ts-track" aria-label="对局进度">
      <button type="button" class="tst-fold" data-fold="room" aria-controls="ts-room-bar" aria-expanded="false" title="大厅、规则、房间号与认输">
        <svg aria-hidden="true" width="18" height="16" viewBox="0 0 18 16" stroke="currentColor" stroke-width="1.7"><path d="M1 3H17M1 8H17M1 13H17"/></svg>房间
      </button>
      ${player(room,0)}
      <div class="ts-numbers">
        <span class="tst-turn" title="${rounds}">回合 ${v.turn} / 10<b>${phase}</b></span>
        <span class="ts-vp">
          <button type="button" data-info="scores" title="区域计分预览" aria-label="胜利点${leader}，查看区域计分预览">
            <span>胜利点<svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 14h12M4 12V7m4 5V2m4 10V5"/></svg></span><b>${leader}</b>
          </button>
          <i style="--vp:${position}%"></i>
        </span>
        <span class="ts-def ts-d${v.defcon}"><span>DEFCON <b>${v.defcon}</b></span>${restrictions(v.defcon)}</span>
      </div>
      ${player(room,1)}
      <button type="button" class="tst-fold" data-fold="race" aria-controls="ts-race" aria-expanded="false" title="太空竞赛轨道、奖励和尝试次数">
        太空<span><b class="ts-f0">${v.space[0]}</b> / <b class="ts-f1">${v.space[1]}</b></span>
      </button>
    </section>
    ${race(v)}
  </div>`
}

const regionOrder = ['eu','as','me','af','ca','sa','sea']
const levels = ['无','存在','支配','控制']

function regionRows(v,key,selected) {
  const {count,bg,adjacent,levels:ranks,points,vp,winner} = breakdown(v,key)
  const leader = winner ?? (vp===0 ? null : Number(vp>0))
  const summary = winner!=null ? sides[winner]+'胜' : vp ? sides[leader]+' +'+Math.abs(vp) : '持平'
  const sea = key==='sea'
  return `<tbody class="${selected?'tst-selected':''}">
    ${sides.map((name,p)=>`<tr>
      ${p===0?`<th rowspan="2" scope="rowgroup">${regionNames[key]}
        <small class="ts-f${leader}">${summary}</small></th>`:''}
      <th scope="row" class="ts-f${p}">${name}</th>
      <td>${count[p]}</td>
      <td>${sea?'—':bg[p]}</td>
      <td>${sea?'—':adjacent[p]}</td>
      <td>${sea?'—':levels[ranks[p]]}</td>
      <td><b>${winner!=null ? (p===winner?'胜':'负') : points[p]}</b></td>
    </tr>`).join('')}
  </tbody>`
}

// Each row previews a separate scoring card, not an accumulated final score.
export function scoresHTML(v,region) {
  const order = regionOrder.includes(region) ? [region,...regionOrder.filter(r=>r!==region)] : regionOrder
  return `<section class="tst-scores">
    <h2>区域计分预览</h2>
    <p>按当前局面独立试算。地区名下显示净得分，实际分数以触发计分时为准。</p>
    <table>
      <thead><tr><th>区域</th><th>阵营</th><th>控国</th><th>战场</th><th>邻接</th><th>态势</th><th>VP</th></tr></thead>
      ${order.map(key=>regionRows(v,key,key===region)).join('')}
    </table>
    ${v.flags?.[73]?'<p>穿梭外交仅影响下次亚洲或中东计分。此处分别试算，结果会随美国排除的战场国而变化。</p>':''}
    ${v.flags?.[35]?'<p>台湾决议案生效期间，若美国控制台湾，亚洲计分时将其视为战场国。</p>':''}
    <p>控国包含战场国。邻接指己方控制且与对方本土相邻的国家。控制欧洲直接获胜。</p>
    <p>东南亚单独计分，泰国值 2 VP，其余每国值 1 VP。终局只计六大区，不另计东南亚。</p>
  </section>`
}
