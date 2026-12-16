import * as game from '../games/reversi.mjs'
import {classic} from './learn-classic.js'

const {chapter,place,show,reply,setup,preview,review,cell}=classic(game,8)

// These two late-game positions replay from the standard four centre discs.
const earlyEnd='E6 F6 F5 D6 D7 G5 C6 D8 C8 F7 D3 C4 F4 F3 C5 B7 E8 C3 G4 G3 A6 E2 H3 C7 F2 E1 B3 B4 G2 H2 G1 A3 A2 A7 B6 E7 E3 B2 A4 B5 A8 F1 F8 G6 A5 B8 G7 G8 D1 H7 D2 H6 H5 H1 C1 B1 H8 H4'
const draw='F5 F6 D3 G5 E6 C5 G6 F7 H5 G4 B5 F4 E8 H6 G7 D6 C6 C4 E3 A5 A6 A7 B6 G8 H7 D7 C8 E7 G3 C7 F3 C3 B3 A4 D8 H3 B8 E2 C2 C1 F2 H2 E1 D1 B1 B7 B4 A3 F8 G2 B2 H8 H1 F1 H4 D2 G1 A1 A2'

export const chapters=[
  chapter('第一局 · 夹住和翻转','',[
    place('D3','你执黑先行。8×8 棋盘中央各有两枚黑白棋。点 D3，让它和 D5 夹住白子 D4。'),
    show('红点标落子，金圈标翻转。D4 由白变黑，黑方从 2 枚增至 4 枚，白方只剩 1 枚。接下来白方走 C3。',reply('C3'),cell('D4')),
    show('白方用 C3 和 E5 沿斜线夹住 D4，又把它翻回白色。小圆点标出可落子的空格。',undefined,cell('D4')),
    ...review(1,'第一手后 D4 还是黑色。'),
    ...preview('C4','点 C4 预览。C4 和 E4 可以沿横向夹住 D4。','虚线圈出将翻转的 D4。点别的圆点能换位置。'),
    show('只有能翻转至少一枚对方棋子的空格才可落子。不能隔着空格或自己的棋子去翻远处的棋。',undefined,cell('D4'))
  ]),
  chapter('多向夹击与翻转范围','D3 C3 C4',[
    place('E3','接上局，换你执白。点 E3，向左看至 C3，向下看至 E5。'),
    show('D3 和 E4 同时翻成白色。落子要检查八个方向，所有被夹住的棋子都得翻转。接下来换你执黑。',setup('F5 F4 E3 F6'),'.cg-report'),
    place('G5','在 G5 落下黑子，看看同一行和斜线上能一起翻转几枚。'),
    show('左边的 F5、E5 和左上方的 F4 都翻了。整排连续的对方棋子都能翻转，只要两端是己方棋子。',setup('E6 F4 G3 E7'),'.cg-report'),
    place('D3','新局面。点 D3 翻转 D4，留意 D4 旁边的白子 E4。'),
    show('E4 仍为白色。刚翻黑的 D4 不会作为新落子去夹 E4。只有从本手落点直接夹住的棋子才会翻转。',undefined,cell('E4'))
  ]),
  chapter('争角与连续行动','F5 F6 E6 D6',[
    place('C7','你执黑。C7 和 G7 都能翻一枚。先走 C7，避开右下角 H8 的斜邻格。'),
    show('G7 仍为空，白方没法借它从 H8 夹到 E5。接下来回到刚才的局面，改让黑方走 G7。',setup('F5 F6 E6 D6 G7'),cell('H8')),
    place('H8','换你执白。点 H8 抢角，沿左上斜线翻转对方棋子。'),
    show('角上的子不可能被两端夹住，因此不会再被翻转。小心把空角送给对方。接下来练习连续行动。',setup('E6 F6 C4 E7 E8 D8 G7'),cell('H8')),
    place('F8','你仍执白。点 F8，让它与 D8 夹住 E8，收掉第 8 行最后一枚黑子。'),
    show('黑方没有合法落点，系统自动跳过。仍轮到白方。只要有合法落点就不能主动跳过。',undefined,'.cg-report'),
    place('E3','再点 E3，沿 E 列由上到下翻转 E4、E5、E6。'),
    show('现在黑方又能落子了。选择落点时要兼顾对方下一手的机会，少翻一枚也可能赢得连续行动。',undefined,'.cg-status')
  ]),
  chapter('终局 · 比较棋子总数',earlyEnd,[
    place('C2','只剩 C2 和 A1 两个空格。你执黑，点 C2，沿左侧和左下方翻转 B2、B3。'),
    show('虽然 A1 仍为空，双方都无合法落点，对局立即结束。黑方以 36 比 27 获胜，空格不计分。接下来看另一局。',setup(draw),'.cg-status'),
    place('A8','你执白，落后 13 枚。点左下角最后一个空格 A8，向右和右上翻转六枚。'),
    show('白方增加一枚新子并翻转六枚，黑方从 38 降到 32，白方从 25 增至 32。子数相同，双方平局。',undefined,'.cg-status')
  ])
]

export function recommend(v){
  if(v?.result||v?.ply>=48)return 3
  return v?.ply>=16?2:v?.ply>=3?1:0
}
