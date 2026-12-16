import * as game from '../games/gomoku.mjs'
import {classic} from './learn-classic.js'

const {chapter,place,show,reply,setup,preview,review,cell,tour,concept}=classic(game,15)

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
    {kind:'intro',title:'让五枚同色棋子排成一条线',
      text:'你用黑子，陪练用白子。黑方先下，双方轮流在空的交叉点放一枚棋子。',
      win:'横、竖或斜着先连成五枚或更多同色棋子就赢。棋盘下满还没人连五，双方平局。',
      goal:'从棋盘中心起步，学会预览、回看，再把三枚黑子接成五枚。'},
    tour('棋盘 · 棋下在线的交点上','.cg-board','棋盘有 15 行、15 列。上方字母标列，左侧数字标行。沿 H 列向下找到第 8 行，那里就是 H8。'),
    tour('中心 · 分清路标和棋子',cell('H8'),'这里的小黑点是定位用的标记，仍可落子。真正的棋子是大圆片，放下后不能移动、替换或取走。'),
    tour('双方 · 看谁执黑、谁先下','.cg-players','名字旁的圆片代表各自的棋子。「我」是你的座位，金色边框表示轮到谁。现在你执黑先下。'),
    tour('操作 · 落子前可以预览','.cg-status','这里提示轮到谁，并记录刚才的落点。默认点一下就落子，打开「防误触」后可以先预览再确认。'),
    tour('棋谱 · 按顺序查看每一手','.cg-side summary','每落一枚棋子算一手。现在是 0 手。等双方都下过棋，就能从这里回看每一手的位置。'),
    place('H8','第一手可以下在任意空点。中心离四边都远，往哪个方向都容易延伸。','点棋盘中央的 H8，放下黑子。'),
    show('黑子落在 H8，红点标出了最后一手。接下来轮到白方，陪练会在左上方回应。',reply('G7'),cell('H8')),
    show('白方刚下在 G7，红点也移到了白子上。H8 的黑子还在，现在又轮到你了。',undefined,cell('G7'),cell('H8')),
    ...preview('F8','从 H8 向左数两列是 F8。在这里落子，下一手就有机会填上中间的空点。','蓝色轮廓是预选位置。此时可以改点别处，还可以取消。',cell('H8')),
    show('两枚黑子中间还空着 G8。接下来陪练会走 E7，我们先回看前两手。',reply('E7'),cell('G8'),cell('H8')),
    ...review(2,'第 2 手刚结束时，只有 H8 和 G7 两枚棋子。回放时不能落子。',cell('G7')),
    place('G8','现在回到第 4 手之后。隔着空点的棋子还不算相连，先把它们接起来。','这次直接点 G8，补上缺口。',cell('F8')),
    show('F8、G8、H8 连成三枚，两头都能继续延伸，这叫「活三」。陪练将占住左端 E8。',reply('E8'),cell('G8'),cell('E8')),
    place('I8','左端被白子挡住了，右端还有空点。沿着同一行加一枚，就能连成四子。','点 H8 右边的 I8。',cell('H8')),
    show('从 F8 到 I8 已有四枚连续黑子。还差右边的 J8。这次陪练会走 K6，留给你机会。',reply('K6'),cell('J8'),cell('I8')),
    place('J8','白方没有封住右端。再接上一枚黑子，就能在同一条直线上连五。','点 J8，下出制胜的一手。',cell('I8')),
    show('你赢了！红圈标出了 F8 到 J8 的五枚黑子。只要一方连五，对局就立刻结束。',undefined,'.cg-status',cell('H8'))
  ]),
  chapter('纵向封堵与两条斜线','G5 G6 F7 G7 I8 G8 K9 G9',[
    concept('先找对方下一手能赢的地方','这一章你一直执黑。轮到你时，除了看自己的棋，也要从对方的棋子出发，沿横、竖和两条斜线找缺口。'),
    place('G10','白方在 G6 到 G9 已连成四子。上端 G5 被黑子占住，只剩下端能连五。','点 G10，挡住白方。',cell('G9')),
    show('白棋两头都被封住，没法再往外接。接下来换个局面，看你能否沿斜线连五。',setup('E5 D6 F6 E9 H8 K7 I9 K10'),cell('G10'),cell('G6')),
    place('G7','从 E5 往右下看。黑方有 E5、F6 和 H8、I9 两段，只差中间一格。','点 G7，把两段接成一条线。',cell('F6')),
    show('从 E5 到 I9 正好五枚。斜着也能赢，但必须在同一条直线上，不能拐弯。再看另一种斜线。',setup('E9 F8 F9 G7 H8 I5 K6 J4'),cell('G7'),cell('I9')),
    place('H6','白方从 F8 向右上有四枚棋子，G7 和 I5 之间的空点一旦补上就能赢。','抢先点 H6，切断这条斜线。',cell('G7')),
    show('你把白棋隔成了两段。封堵时要占住对方连五所缺的那个点，只下在旁边挡不住。',undefined,cell('H6'),cell('I5'))
  ]),
  chapter('主动进攻 · 一手两用','F8 F6 G8 G6 H8 K5',[
    concept('给自己留两条赢棋的路','每次只能下一枚。如果你有两个能立刻连五的空点，而对方自己又不能马上赢，就来不及同时堵住它们。'),
    place('I8','你执黑。F8 到 H8 已有三枚，向右添一枚后，左右两头还都能继续接。','点 I8，连成四子。',cell('H8')),
    show('两端都有空位的连续四子叫「活四」。你在 E8 或 J8 都能赢。陪练将挡住 E8。',reply('E8'),cell('E8'),cell('J8')),
    place('J8','白方只能占住一头，右边还留着另一条赢棋的路。','点 J8，把右端接成五子。',cell('I8')),
    show('黑方连五获胜。接下来换个局面，试试用同一枚棋子同时向两个方向进攻。',setup('G8 D5 I8 F5 H7 K9 H9 J6'),cell('J8')),
    place('H8','横着看，G8 和 I8 缺中间一子。竖着看，H7 和 H9 也缺同一个点。','点交汇处 H8。',cell('H7')),
    show('这一手造出了两个活三，叫「双活三」。同桌采用自由规则，黑白双方都可以这样下。',undefined,cell('H8')),
    show('同一手形成两个四连也合法。接下来换一局，看看双方都只差一枚时，谁有机会先赢。',setup('F8 F6 G8 G6 H8 H6 I8 I6'),'.cg-status'),
    place('J8','白方在第 6 行、你在第 8 行都有四连。轮到你了，先赢就无需再防守。','点 J8，接在黑子右边。',cell('I6')),
    show('黑方先连成五子，白方没有机会再接一枚。攻防都紧急时，先看自己能否立刻取胜。',undefined,'.cg-status',cell('J8'))
  ]),
  chapter('终局 · 长连和平局','E8 E6 F8 F5 G8 J6 I8 I10 J8 K7',[
    concept('连得更多，或者一直没连成','最后试两种特殊结局。你都执黑，先把两段接成长线，再亲手填满一张还没有五连的棋盘。'),
    place('H8','同桌的自由规则允许一次连成超过五枚。第 8 行左边三枚、右边两枚，中间只差一个点。','点 H8，接起两段黑子。',cell('G8')),
    show('六枚黑子连成一线，这叫「长连」，也算获胜。接下来换到一盘只剩一个空点的棋。',setup(drawPrefix()),cell('H8'),cell('J8')),
    place('A1','满盘时仍然只看有没有连五。双方都还没有五连，左上角是最后的机会。','点 A1，填满棋盘。',cell('B1')),
    show('225 个交叉点都已有棋子，没有一方连五，所以是平局。黑方先手多一枚棋子也不会加分。',undefined,'.cg-status',cell('A1'))
  ])
]

export function recommend(v){
  if(v?.result)return 3
  return v?.ply>=8?2:v?.ply>=3?1:0
}
