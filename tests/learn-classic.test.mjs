import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as gomoku from '../games/gomoku.mjs'
import * as reversi from '../games/reversi.mjs'
import * as five from '../ui/learn-gomoku.js'
import * as flip from '../ui/learn-reversi.js'

const cell=(code,n)=>(Number(code.slice(1))-1)*n+code.charCodeAt(0)-65
const play=(game,s,i)=>game.play(s,s.turn,{index:i,ply:s.ply})
function replay(game,n,step){
  const s=step.moves.reduce((s,i)=>play(game,s,i),game.create())
  return [s,play(game,s,cell(step.choices[step.answer],n))]
}
for(const [game,lesson,n] of [[gomoku,five,15],[reversi,flip,8]]){
  test((n===15?'五子棋':'黑白棋')+'教学逐手复盘，棋盘坐标、备选落点和计分与引擎一致',()=>{
    const steps=lesson.lessons.flatMap(c=>c.steps)
    assert.ok(steps.length>=7)
    for(const step of steps){
      assert.ok(step.prompt&&step.hint&&step.explain)
      assert.ok(step.choices.length>=2&&step.choices.length<=4)
      assert.equal(new Set(step.choices).size,step.choices.length)
      assert.ok(step.choices[step.answer])
      const [s,t]=replay(game,n,step)
      assert.equal(t.ply,s.ply+1)
      assert.equal(t.board[t.last],s.turn+1)
      assert.ok(game.view(s).legal.includes(t.last))
      const start=cell(step.frame||'A1',n),span=n===15&&step.frame?9:n
      for(const coord of step.choices){
        const i=cell(coord,n)
        assert.ok(i%n>=start%n&&i%n<start%n+span)
        assert.ok(Math.floor(i/n)>=Math.floor(start/n)&&Math.floor(i/n)<Math.floor(start/n)+span)
      }
      for(const [state,stats,solved] of [[s,step.before,false],[t,step.after,true]]){
        const html=lesson.scene(step,solved)
        assert.equal(Number(stats[1][1]),state.board.filter(x=>x===1).length)
        assert.equal(Number(stats[2][1]),state.board.filter(x=>x===2).length)
        assert.deepEqual(Array.from(html.matchAll(/data-pick="(\d+)"/g),m=>+m[1]),solved?[]:step.choices.map((_,i)=>i))
        assert.doesNotMatch(html,/undefined|NaN|<script|\sonclick=/)
        if(!solved)for(const key of step.choices)assert.ok(html.includes('>'+key+'</button>'))
      }
    }
  })
}

test('五子棋教学覆盖堵四、双活三、长连及满盘平局',()=>{
  const step=i=>replay(gomoku,15,five.lessons.flatMap(c=>c.steps)[i])
  for(const i of [4,6]){
    const [before,after]=step(i)
    assert.equal(play(gomoku,{...before,turn:1},after.last).result.winner,1)
    assert.ok(gomoku.view(after).legal.every(j=>!play(gomoku,after,j).result))
  }
  const fork=step(8)[1]
  for(const key of ['G8','H8','I8','H7','H9'])assert.equal(fork.board[cell(key,15)],1)
  for(const key of ['F8','J8','H6','H10'])assert.equal(fork.board[cell(key,15)],0)
  assert.equal(step(10)[1].line.length,6)
  assert.equal(step(11)[1].ply,225)
  assert.equal(step(11)[1].result.winner,null)
})

test('黑白棋教学覆盖多向夹击、禁止连锁、送角、自动跳过与有空格终局',()=>{
  const step=i=>replay(reversi,8,flip.lessons.flatMap(c=>c.steps)[i])
  assert.equal(step(4)[1].flipped.length,3)
  assert.deepEqual(step(5)[1].flipped,[cell('D4',8)])
  assert.equal(step(5)[1].board[cell('E4',8)],2)
  const [before,after]=step(6)
  assert.ok(reversi.view(play(reversi,before,cell('G7',8))).legal.includes(63))
  assert.ok(!reversi.view(after).legal.includes(63))
  assert.equal(step(8)[1].turn,1)
  assert.equal(step(9)[1].turn,0)
  const early=step(10)[1]
  assert.equal(early.board[0],0)
  assert.equal(early.result.winner,0)
  assert.deepEqual(reversi.view(early).counts,[36,27])
  assert.deepEqual(reversi.view(step(11)[1]).counts,[32,32])
  assert.equal(step(11)[1].result.winner,null)
})
