import * as game from '../games/gomoku.mjs'
import {classic} from './learn-classic.js'

const {chapter,place,show,reply,setup,preview,review,cell}=classic(game,15)

// A 2-2 stripe changes phase every row. No horizontal, vertical or
// diagonal run can exceed two, including when the final black stone lands.
function drawPrefix(){
  const sides=[[],[]]
  for(let y=0;y<15;y++)for(let x=0;x<15;x++){
    const key=String.fromCharCode(65+x)+(y+1)
    if(key!=='A1')sides[(x+2*y)%4<2?0:1].push(key)
  }
  return sides[0].flatMap((k,i)=>[k,sides[1][i]]).join(' ')
}

export const chapters=[
  chapter('第一局 · 从中心连到五子','',[
    place('H8','你执黑先行。横看 H 列、竖看第 8 行，点正中央 H8 放下第一枚棋子。'),
    show('棋盘共 15×15 个交叉点，第一手可选任意空点。红点标出最后一手。接下来白方将落在 G7。',reply('G7'),cell('H8')),
    show('白方落在 G7。双方轮流各下一枚，落定的棋子不能移动、覆盖或翻转。',undefined,cell('G7')),
    ...preview('F8','点 F8 预览。它在 H8 左边两列，中间留出一个交叉点。','蓝色轮廓标出预选棋位。点别处可以改选。'),
    show('F8 和 H8 之间还空着 G8。白方接下来走 E7，我们来回看开局。',reply('E7'),cell('G8')),
    ...review(2,'此时 F8 和 E7 还没有棋子。'),
    place('G8','回到第 4 手后的局面，防误触已恢复关闭。点 G8，连起 F8 和 H8。'),
    show('这三枚黑子两头 E8、I8 都空着，叫作活三。白方将挡住左端 E8。',reply('E8'),cell('G8')),
    place('I8','左端被封住了。把黑棋向右延伸，点 I8 连成四子。'),
    show('白方接下来走 K6，留下了 J8 这个空点。',reply('K6'),cell('J8')),
    place('J8','点 J8 补上第五枚。横、竖和两种斜线，任一方向先连五子都能赢。'),
    show('红圈标出从 F8 到 J8 的五连。先连成五子立即取胜，白方没有再走一步的机会。',undefined,'.cg-status')
  ]),
  chapter('纵向封堵与两条斜线','G5 G6 F7 G7 I8 G8 K9 G9',[
    place('G10','观察 G 列。G5 已有黑子，G6 到 G9 是白方四连。抢先占住另一端 G10。'),
    show('白棋两端都被封住了。先查对方下一手能赢的位置，再考虑进攻。接下来换到斜线局面。',setup('E5 D6 F6 E9 H8 K7 I9 K10'),cell('G10')),
    place('G7','从 E5 开始向右下看。F6 与 H8 之间还差一枚，点 G7 把这条斜线接起来。'),
    show('E5 到 I9 正好连五。必须沿同一条直线连续排列，中间不能隔空。接下来练习另一条斜线。',setup('E9 F8 F9 G7 H8 I5 K6 J4'),'.cg-win'),
    place('H6','从 F8 往右上看，白方已有 F8、G7、I5、J4。点 H6 堵住中间的空点。'),
    show('你把对方的斜线分成两段，消除了下一手的威胁。挡在旁边无法切断这条线。',undefined,cell('H6'))
  ]),
  chapter('主动进攻 · 一手两用','F8 F6 G8 G6 H8 K5',[
    place('I8','黑方已有三子。点 I8 向右延伸，注意看两头 E8 和 J8。'),
    show('两头都空着的连续四子叫活四。白方一次只能挡住一头。看看白方挡 E8 后会发生什么。',reply('E8'),cell('I8')),
    place('J8','另一端 J8 仍然是空点，点它拿下这局。'),
    show('白方挡一头，你就从另一头连五。接下来试试同时向两个方向进攻。',setup('G8 D5 I8 F5 H7 K9 H9 J6'),'.cg-win'),
    place('H8','横向看 G8、I8，纵向看 H7、H9。点两条线交汇的 H8。'),
    show('这一手做出两个活三。同桌采用自由规则，黑白双方都没有三三、四四等禁手。再看双方都有四连的局面。',setup('F8 F6 G8 G6 H8 H6 I8 I6'),cell('H8')),
    place('J8','白方在第 6 行、黑方在第 8 行都有四连。轮到你，点 J8 抢先连五。'),
    show('能立即获胜时，优先下制胜子。对方的四连没有机会再延伸。',undefined,'.cg-status')
  ]),
  chapter('终局 · 长连和平局','E8 E6 F8 F5 G8 J6 I8 I10 J8 K7',[
    place('H8','第 8 行左边是三枚黑子，右边是两枚。点 H8 把它们全部连起来。'),
    show('黑方连成六子。自由规则下，五枚或更多连续同色棋子都能获胜。接下来看一盘只剩一个空点的棋。',setup(drawPrefix()),'.cg-win'),
    place('A1','双方都没有五连。请在左上角 A1 填上最后一个空点。'),
    show('棋盘已满，双方都没有连五，本局平局。黑方先手多一枚棋子不会带来额外得分。',undefined,'.cg-status')
  ])
]

export function recommend(v){
  if(v?.result)return 3
  return v?.ply>=8?2:v?.ply>=3?1:0
}
