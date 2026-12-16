import * as game from '../games/reversi.mjs'
import {classic} from './learn-classic.js'

const {chapter,place,show,reply,setup,preview,review,cell,tour,concept}=classic(game,8)

// These two late-game positions replay from the standard four centre discs.
const earlyEnd='E6 F6 F5 D6 D7 G5 C6 D8 C8 F7 D3 C4 F4 F3 C5 B7 E8 C3 G4 G3 A6 E2 H3 C7 F2 E1 B3 B4 G2 H2 G1 A3 A2 A7 B6 E7 E3 B2 A4 B5 A8 F1 F8 G6 A5 B8 G7 G8 D1 H7 D2 H6 H5 H1 C1 B1 H8 H4'
const draw='F5 F6 D3 G5 E6 C5 G6 F7 H5 G4 B5 F4 E8 H6 G7 D6 C6 C4 E3 A5 A6 A7 B6 G8 H7 D7 C8 E7 G3 C7 F3 C3 B3 A4 D8 H3 B8 E2 C2 C1 F2 H2 E1 D1 B1 B7 B4 A3 F8 G2 B2 H8 H1 F1 H4 D2 G1 A1 A2'

export const chapters=[
  chapter('第一局 · 夹住和翻转','',[
    {kind:'intro',title:'夹住对方的棋子，把它翻成自己的颜色',
      text:'你执黑先下，陪练执白。双方轮流在空格放一枚棋子，每手都要夹住并翻转至少一枚对方的棋子。',
      win:'双方都无处可下时结束。此时棋子多的一方获胜，数量相同就是平局。',
      goal:'亲手翻转第一枚白子，看看它怎样被翻回去，再用预览判断下一手会翻哪些棋子。'},
    tour('棋盘 · 找到落子的格子','.cg-board','棋盘有 8 行、8 列，棋子放在格子里。上方字母标列，左侧数字标行。沿 D 列向下数第 4 格就是 D4。'),
    tour('棋子 · 黑白两面',cell('D4'),'开局中央摆着两黑两白。D4 这枚白子翻面后就算你的黑子。棋子会反复变色，但不会移动或被取走。'),
    tour('小圆点 · 允许落子的位置',cell('D3'),'只有落下后能夹住对方棋子的空格才有小圆点。这里的 D3 可以下，因为再向下隔着一枚白子就有黑子。'),
    tour('双方 · 看颜色、子数和轮次','.cg-players','「我」是你的座位，金色边框表示轮到谁。名字旁的数字是当前棋子数。开局各有 2 枚，最后才比较多少。'),
    tour('操作 · 看清会翻哪些子','.cg-status','这里会显示上一手翻了几枚。打开「防误触」，就能在落子前先看翻转范围和双方子数的变化。'),
    tour('棋谱 · 回看棋子如何变色','.cg-side summary','每落一枚棋子算一手。开局还没人下，所以是 0 手。等双方都走过，你可以在这里追踪每一次翻转。'),
    place('D3','两枚黑子在直线上夹住白子，就会自动把它翻黑。D4 下方已有黑子 D5。','点 D3，从上方夹住 D4。',cell('D5')),
    show('红点是刚落下的黑子，金圈是刚翻黑的 D4。你新下一枚，又翻来一枚，黑子从 2 枚变成 4 枚。',undefined,cell('D4'),'.cg-report'),
    show('白方只剩 1 枚，但棋子还会变色。现在陪练会走 C3，利用右下方的白子 E5。',reply('C3'),cell('C3'),cell('E5')),
    show('C3 和 E5 沿斜线夹住了 D4，它又变成白色。双方现在各有 3 枚。我们回看刚才的变化。',undefined,cell('D4'),'.cg-report'),
    ...review(1,'第一手后 D4 还是黑色。回放中只能看棋，不能落子。',cell('D4')),
    ...preview('C4','横着也能夹击。D4 右边有黑子 E4，左边的 C4 可以和它配合。','蓝色虚线圈出了将翻转的 D4。你还可以改选或取消。',cell('E4')),
    show('D4 又成了黑子。你已经沿竖线、斜线和横线看过翻转了。下一章试试一手同时翻转多个方向。',undefined,cell('D4'),'.cg-report')
  ]),
  chapter('多向夹击与翻转范围','D3 C3 C4',[
    concept('从新落下的棋子出发，检查八个方向','沿横、竖和两条斜线分别往两头看。如果紧挨着一串对方棋子，另一端又是自己的棋子，就要把这一串全部翻过来。'),
    place('E3','接上局，换你执白。从 E3 向左有白子 C3，向下有白子 E5，两边各夹着一枚黑子。','点 E3，同时夹住两枚黑子。',cell('E4')),
    show('D3 和 E4 一起翻成了白色。只要夹住就要翻，不能只挑一个方向。下一局换你执黑。',setup('F5 F4 E3 F6'),'.cg-report',cell('D3')),
    place('G5','对方的棋子连续排成一串，也能一起夹住。看 G5 左边的两枚白子和左上方的一枚白子。','点 G5，向两个方向夹击。',cell('E5')),
    show('左边的 F5、E5 和左上方的 F4 都翻黑了。一条线上遇到空格或自己的棋子就停，不能再隔过去翻。',setup('E6 F4 G3 E7'),'.cg-report',cell('F4')),
    place('D3','新局面。你仍执黑。只有从新落点出发才能翻子，翻过来的棋子不会引起连锁翻转。','点 D3，留意右下方的 E4。',cell('E4')),
    show('D4 翻黑了。虽然 D4 和 F4 之间现在夹着 E4，但 D4 不是这次新下的子，所以 E4 仍为白色。',undefined,cell('E4'),cell('D4'))
  ]),
  chapter('争角与连续行动','F5 F6 E6 D6',[
    concept('角落为什么特别重要','要翻一枚棋子，必须在它两端都有棋子。四个角的外侧没有格子，谁先占角，谁就能一直保住这枚子。'),
    place('C7','你执黑。C7 和 G7 都能翻一枚，但 G7 紧挨着空角，可能让对手下一手就占住 H8。','点 C7，避开右下角。',cell('H8')),
    show('G7 仍为空，白方不能从 H8 夹到 E5。我们退回刚才的局面，改让黑方走 G7，看看区别。',setup('F5 F6 E6 D6 G7'),cell('H8'),cell('G7')),
    place('H8','现在换你执白。沿 H8 往左上看，黑子 G7、F6、E5 的另一端是白子 D4。','点 H8，抢占右下角。',cell('G7')),
    show('这次翻了三枚，还守住了一个不会变色的角。挑落点时也要想一想，对方下一手能下在哪里。',setup('E6 F6 C4 E7 E8 D8 G7'),cell('H8'),'.cg-report'),
    concept('有时能连走两手','如果轮到一方时没有任何合法落点，系统就会跳过这一方。只要还有能翻子的空格，就不能主动跳过。'),
    place('F8','你执白。D8 是白子，旁边的 E8 是第 8 行仅剩的黑子，黑方下一手还可以利用它。','点 F8，把 E8 翻成白色。',cell('E8')),
    show('黑方现在没有地方能翻转白子，系统自动跳过了它。看行动记录，接下来仍轮到你。',undefined,'.cg-report','.cg-turn'),
    place('E3','白方多出一次行动机会，但仍要夹住黑子。E7 是白子，它上面紧挨着三枚黑子。','点 E3，从上方夹住这三枚。',cell('E7')),
    show('E4、E5 和 E6 都翻白了。黑方现在又能落子，双方恢复轮流行动。',undefined,'.cg-status',cell('E5'))
  ]),
  chapter('终局 · 比较棋子总数',earlyEnd,[
    concept('什么时候停止下棋','棋盘下满，或者虽然还有空格但双方都不能翻子，对局就结束。只数棋盘上现有的黑子和白子，空格不算。'),
    place('C2','你执黑，只剩 C2 和 A1 两个空格。从 C2 可以向左夹住 B2，向左下夹住 B3。','点 C2，翻转这两枚白子。',cell('B2')),
    show('A1 虽然还空着，但双方在这里都翻不到子。棋局立即结束，你以黑 36、白 27 获胜。',setup(draw),'.cg-status',cell('A1')),
    place('A8','换你执白。现在黑 38、白 25。每翻一枚，白方多一枚，黑方少一枚，差距就缩小两枚。','点最后一个空格 A8。',cell('B8')),
    show('白方新下一枚，又翻来六枚。白方从 25 增到 32，黑方从 38 降到 32。双方一样多，本局平局。',undefined,'.cg-status','.cg-players')
  ])
]

export function recommend(v){
  if(v?.result||v?.ply>=48)return 3
  return v?.ply>=16?2:v?.ply>=3?1:0
}
