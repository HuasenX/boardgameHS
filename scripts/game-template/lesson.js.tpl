// __TITLE__ · 此处使用固定牌序。教学不会创建房间、发出请求或改动对局。
function scores([mine,theirs]){
  return [['我的星标',String(mine)],['对手星标',String(theirs)]]
}
function turn(round,hand,opponent,before,after,task){
  return {
    round,hand,opponent,before:scores(before),after:scores(after),
    choices:hand.map(card=>card+' 点'),...task
  }
}
export const inlineChoices=true
export const lessons=[{
  title:'四轮出牌，争夺星标',
  steps:[
    turn(1,[1,3,5,6],2,[0,0],[0,1],{
      prompt:'你在 1 号位，先出牌。第一轮只值 1 枚星标。打出最小的牌，把大牌留给后面。',
      answer:0,
      hint:'每张牌只能用一次。先选手里点数最低的那张。',
      explain:'你打出 1 点，对手跟出 2 点，拿走本轮的 1 枚星标。对手出牌前，你看不到他的手牌。'
    }),
    turn(2,[6,5,3],3,[0,1],[2,3],{
      prompt:'第二轮换对手先出，他打出 3 点。用最小的代价拿到本轮的 2 枚星标。',
      answer:2,
      hint:'最高点数相同也能拿到全部奖励。你可以省下 5 点和 6 点。',
      explain:'你也出 3 点。两人并列最高，各得 2 枚星标。每轮的起始玩家会顺移一个座位。'
    }),
    turn(3,[5,6],4,[2,3],[5,3],{
      prompt:'第三轮你先出。下一轮值 4 枚星标，这轮请留住 6 点。',
      answer:0,
      hint:'请选择 5 点。先出牌的人还看不到对手本轮会打什么。',
      explain:'你出 5 点，对手出 4 点。你拿到 3 枚星标，以 5 比 3 领先。每轮用过的牌都不会再回到手里。'
    }),
    turn(4,[6],6,[5,3],[9,7],{
      prompt:'最后一轮，双方都打出了仅剩的 6 点。这轮值 4 枚星标。整局谁获胜？',
      choices:['对手获胜','我获胜','全局平手'],answer:1,
      hint:'本轮两人各加 4。请把奖励加到各自已有的星标上，再比较总数。',
      explain:'双方各得 4 枚星标。你的总数是 9，对手是 7，你获胜。四轮总数相同才是并列获胜。',
      tally:true
    })
  ]
}]

export function scene(step,solved){
  const {round,hand,opponent,tally}=step
  const mine=solved||tally?hand[tally?0:step.answer]:null
  const theirs=solved||round%2===0?opponent:null
  const scores=solved?step.after:step.before
  // Only fixed labels and numeric fields are rendered as HTML.
  function seat(label,card,points){
    return `<div style="flex:1;text-align:center">${label} · ★ ${Number(points)}
      <div style="display:grid;place-items:center;margin:8px auto;width:54px;height:68px;border:2px solid #ddc383;border-radius:8px;font:bold 26px Georgia;background:${card?'#ffefba;color:#1c3342':'#284655;color:#e3c788'}">${card?Number(card):'?'}</div>
    </div>`
  }
  const choices=tally?['对手获胜','我获胜','全局平手']:hand.map(n=>Number(n)+' 点')
  const actions=choices.map((label,i)=>`<button type="button" data-pick="${i}" style="min-height:46px;min-width:48px;padding:7px 11px;background:#ffe095;color:#152e3b;border-radius:8px;font-weight:700">${label}</button>`).join('')
  const left=hand.filter(n=>n!==mine)
  const message=left.length?'剩余手牌　'+left.map(n=>Number(n)).join(' · '):'终局　你以 '+Number(scores[0][1])+' 比 '+Number(scores[1][1])+' 获胜'
  return `<section style="width:100%;padding:14px;background:#172f3d;color:#fff0c8;border-radius:14px;text-align:center">
    <strong>第 ${Number(round)} 轮　★ × ${Number(round)}</strong>
    <div style="display:flex;gap:10px;margin:12px auto 4px;max-width:360px">
      ${seat('我',mine,scores[0][1])}${seat('对手',theirs,scores[1][1])}
    </div>
    ${solved?message:`<div>${tally?'比较整局总分':'选择手牌'}</div><div style="margin-top:8px;display:flex;flex-wrap:wrap;justify-content:center;gap:7px">${actions}</div>`}
  </section>`
}
