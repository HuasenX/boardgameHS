// Only the part of an event which still matters after resolution belongs here.
// The original card, including any one-time instructions, stays one click away.
const sides=['苏联','美国']
const regions={eu:'欧洲',as:'亚洲',me:'中东',af:'非洲',ca:'中美洲',sa:'南美洲'}
const turn='本回合结束时失效'
const game='持续至终局'
const ongoing={
  9:['苏联将全部行动点用于东南亚时，额外获得 1 点。',turn],
  16:['已满足《北约》的前置条件。',game],
  17:['《北约》不再保护法国。',game],
  23:['已满足《北约》的前置条件。',game],
  25:['美国每张行动牌 +1 行动点，最多 4 点。',turn],
  27:['苏联不能在日本政变或调整阵营。',game],
  35:['美国控制台湾时，亚洲及终局计分将台湾视为战场国。','美国打出《中国牌》后取消'],
  41:['美国用行动点在战场国政变不降 DEFCON。事件免费政变除外。',turn],
  42:['美国每轮弃一张至少 2 行动点的牌掷骰。无牌可弃时只能打计分牌。','掷出 1 至 4 脱困，可跨回合'],
  43:['双方政变掷骰均 −1。',turn],
  44:['苏联每轮弃一张至少 2 行动点的牌掷骰。无牌可弃时只能打计分牌。','掷出 1 至 4 脱困，可跨回合'],
  50:['美国若未执行《联合国干预》，苏联先得 3 VP。','美国下一行动轮出牌时结算'],
  51:['苏联每张行动牌 +1 行动点，最多 4 点。',turn],
  55:['《北约》不再保护西德。','直至《推倒这堵墙》生效'],
  59:['美国将有效战争牌用于事件或行动时，苏联得 2 VP。太空竞赛除外。','直至《邪恶帝国》生效'],
  60:['任一方执行《联合国干预》时，苏联再得 1 VP。',turn],
  65:['《阿以战争》事件不能生效。',game],
  68:['已满足《团结工会》的前置条件。',game],
  73:['美国可排除当地一个苏联控制的战场国。东南亚及终局计分除外。','下次亚洲或中东计分后弃置'],
  82:['《恐怖主义》针对美国时，美国随机弃两张牌。',game],
  83:['《社会主义政府》事件不能生效。',game],
  87:['苏联不能在欧洲政变。执行《公开性》时额外获得行动点。',game],
  93:['美国调整阵营掷骰 −1。',turn],
  96:['《维利·勃兰特》已取消，不能再生效。',game],
  97:['《鲜花力量》已取消，不能再生效。',game],
  98:['美国手牌持续向苏联公开。',turn],
  106:['行动轮内 DEFCON 变为 2，轮末美国控制加拿大，可在已有美方影响力的国家加 1 点。','可跨回合反复触发，直至《泥潭》生效'],
  109:['美国每次尝试政变，苏联得 1 VP，无论成败。',turn],
  110:['《穆斯林革命》事件不能生效。',game]
}

export function effectInfo(id,f){
  const side=sides[f[id]]
  switch(id){
    case 21:{
      const except=[f[17]&&'法国',f[55]&&'西德'].filter(Boolean)
      return ['美国控制的欧洲国家免受苏联政变、调整阵营及《局部战争》。'+
        (except.length?'政变和调整保护不含'+except.join('、')+'。':''),game]
    }
    case 31:{
      const counts=f.purgeBySeat??sides.map((_,p)=>p===f[31]?f.purgeCount||1:0)
      const penalty=counts.map((n,p)=>n?sides[p]+' −'+n:'').filter(Boolean).join('，')
      return ['每张行动牌的行动点修正为'+penalty+'，最低 1 点。',turn,penalty]
    }
    case 40:return [side+'尝试政变即负。可从'+(f[40]?'西德或土耳其':'古巴')+'移除己方 2 点影响力解除。','解除或本回合结束时失效',side+'政变即负']
    case 49:return [side+'须将本牌用于行动点，强制计分优先。','下一行动轮须用，打出或弃掉后解除',side+'须用行动点']
    case 69:return ['中美洲、南美洲政变掷骰，'+side+' +1，'+sides[1-f[69]]+' −1。',turn,side+' +1']
    case 86:return [(f[86]?'美国本回合可行动到第 8 轮。':'')+'《石油输出国组织》事件不能生效。','封锁持续至终局']
    case 94:return ['苏联不能用行动点在'+regions[f[94]]+'放置影响力。事件放置不受限。',turn,regions[f[94]]]
    default:return ongoing[id]
  }
}
