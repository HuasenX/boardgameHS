// A lesson is a replay prefix plus one move. Both sides of a diagram use the
// game's own view so that captures, skips, victories and draws match live play.
const seat=['黑方','白方']
const letter=x=>String.fromCharCode(65+x)
const coord=(i,n)=>letter(i%n)+(1+Math.floor(i/n))
const at=(key,n)=>(Number(key.slice(1))-1)*n+key.charCodeAt(0)-65
const side=v=>!v.result?seat[v.turn]:v.result.winner===null?'平局':seat[v.result.winner]+'胜'

function metrics(v,n,solved){
  const third=n===8?(solved?['本手翻转',v.flipped.length+' 枚']:['可下',v.legal.length+' 格']):
    v.line.length?['连线',v.line.length+' 子']:['空位',225-v.ply+' 个']
  return [[v.result?'终局':'轮到',side(v)],['黑子',String(v.board.filter(i=>i===1).length)],
    ['白子',String(v.board.filter(i=>i===2).length)],third]
}

export function classic(game,n){
  const move=(s,index)=>game.play(s,s.turn,{ply:s.ply,index})
  function step(sequence,choices,correct,prompt,hint,explain,frame=n===8?'A1':'D4'){
    const moves=sequence?sequence.split(' ').map(k=>at(k,n)):[]
    const initial=moves.reduce(move,game.create())
    const answer=choices.indexOf(correct)
    const a=game.view(initial),b=game.view(move(initial,at(correct,n)))
    return {prompt,hint,explain,choices,answer,moves,frame,
      before:metrics(a,n,false),after:metrics(b,n,true)}
  }
  function scene(step,solved){
    const s=step.moves.reduce(move,game.create())
    const v=game.view(solved?move(s,at(step.choices[step.answer],n)):s)
    return board(v,n,step,solved)
  }
  return {step,scene}
}

function board(v,n,step,solved){
  const go=n===15,full=go&&!step.frame,count=go?full?15:9:8
  const origin=at(step.frame||'A1',n),dx=origin%n,dy=Math.floor(origin/n)
  const gap=248/count,base=21+gap/2,end=269-gap/2,r=gap*(go ? .438 : .423)
  const key=(go?'five':'flip')+(v.ply+1)
  const xy=i=>[base+gap*(i%n-dx),base+gap*(Math.floor(i/n)-dy)]
  const label=(x,y,t,size=11)=>`<text x="${x}" y="${y}" fill="${go?'#56351c':'#f3eed2'}" font-size="${size}" font-family="system-ui,sans-serif" font-weight="700" text-anchor="middle" dominant-baseline="central">${t}</text>`
  const circle=(x,y,r,fill,stroke='none',width=1)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`
  const id=k=>`url(#${key}-${k})`
  let svg=`<svg viewBox="0 0 280 280" width="100%" height="100%" style="display:block;position:absolute;inset:0" role="img" aria-label="${go?'五子棋':'黑白棋'}，${side(v)}${!full&&go?'，中央局部':''}">
    <defs>
      <linearGradient id="${key}-field" x2="1" y2="1"><stop stop-color="${go?'#f5d095':'#29705c'}"/><stop offset="1" stop-color="${go?'#d99e5e':'#104838'}"/></linearGradient>
      <radialGradient id="${key}-black" cx=".34" cy=".28" r=".72"><stop stop-color="#555f65"/><stop offset=".6" stop-color="#171e23"/><stop offset="1" stop-color="#070a0e"/></radialGradient>
      <radialGradient id="${key}-white" cx=".35" cy=".3" r=".72"><stop stop-color="#fff"/><stop offset=".7" stop-color="#f9f7ec"/><stop offset="1" stop-color="#c8c5b8"/></radialGradient>
    </defs>
    <rect x="1" y="1" width="278" height="278" rx="12" fill="${id('field')}" stroke="${go?'#9a6730':'#153e32'}" stroke-width="2"/>`
  if(go)for(let j=0;j<28;j++){
    const y=15+j*9
    svg+=`<path d="M5 ${y}q58 ${j%4+2} 127 0t143 -1" stroke="#9b4a19" fill="none" opacity=".09"/>`
  }
  const left=full?base:21,right=full?end:269
  let grid=''
  for(let t=0;t<=count;t++){
    if(t<count){
      const pos=base+gap*t
      svg+=label(pos,11,letter(t+dx))+label(11,pos,t+dy+1)
    }
    if(go&&t===count)break
    const p=(go?base:21)+t*gap
    grid+=`M${left} ${p}H${right} M${p} ${left}V${right}`
  }
  svg+=`<path d="${grid}" stroke="${go?'#805528':'#0a3229'}" stroke-width="${full ? .8 : 1.1}" opacity=".88"/>`
  for(const [i,piece] of v.board.entries()){
    const [x,y]=xy(i)
    if(x<21||x>269||y<21||y>269)continue
    if(piece){
      svg+=circle(x+.6,y+1.25,r,'#0a201d4a')+circle(x,y,r,id(piece===1?'black':'white'),piece===1?'#0e1011':'#b7b3a6',.7)
      if(i===v.last)svg+=circle(x,y,Math.max(2,r*.24),'#e93627','#fff1d4',.8)
      if(solved&&v.flipped?.includes(i))svg+=circle(x,y,r+.6,'none','#ffc751',2.3)
    }else if(go){
      if(i===112||([3,11].includes(i%15)&&[3,11].includes(Math.floor(i/15))))
        svg+=circle(x,y,full?2:2.8,'#754521')
    }else if(v.legal.includes(i)&&!solved)svg+=circle(x,y,3.4,'#adddc4')
  }
  if(v.line?.length){
    const [start,finish]=[Math.min(...v.line),Math.max(...v.line)].map(xy)
    svg+=`<path d="M${start.join(' ')} L${finish.join(' ')}" stroke="#f4a524" stroke-width="3" stroke-linecap="round"/>`
    svg+=circle(...xy(v.last),3.2,'#e93627','#fff1d4',.9)
  }
  const controls=solved?'':step.choices.map((c,i)=>{
    const target=at(c,n),[x,y]=xy(target)
    const piece=v.board[target]
    const text=piece===1?'#fff':piece===2?'#152925':go?'#fff':'#172e29'
    const fill=piece?'transparent':go?'#106357':'#ffe7a5'
    const size=full?(piece?21:27):go?26:29
    return `<button data-pick="${i}" type="button" aria-label="${coord(target,n)}${piece?' 已有'+seat[piece-1]+'棋子':''}" style="position:absolute;left:${100*x/280}%;top:${100*y/280}%;transform:translate(-50%,-50%);display:grid;place-items:center;min-width:0;min-height:0;width:${100*size/280}%;height:${100*size/280}%;border-radius:50%;padding:0;margin:0;border:2px solid ${piece?'#c33223':'#fff4c6'};background:${fill};box-shadow:0 1px 4px #18352a66;color:${text};white-space:nowrap;font:bold ${full?'10':c.length===3?'11':'12'}px/1 system-ui,sans-serif;cursor:pointer">${coord(target,n)}</button>`
  }).join('')
  return `<div style="position:relative;aspect-ratio:1;width:min(100%,280px);margin:auto;isolation:isolate">${svg}</svg>${controls}</div>`
}
