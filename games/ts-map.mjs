// Standard setup and graph transcribed from the supplied TS Game Engine
// Mapboard and Calculations sheets. Coordinates are approximate lon/lat.
// Each edge is listed once, including the links to the two superpowers.
// id, name, stability, longitude, latitude, links, battleground
const board = {
  ca: [
    ['mexico', '墨西哥', 2, -102, 23, 'us guatemala', true],
    ['guatemala', '危地马拉', 1, -91, 16, 'elsalvador honduras'],
    ['elsalvador', '萨尔瓦多', 1, -89, 13.7, 'honduras'],
    ['honduras', '洪都拉斯', 2, -86, 15, 'costarica nicaragua'],
    ['costarica', '哥斯达黎加', 3, -84, 10, 'nicaragua panama'],
    ['nicaragua', '尼加拉瓜', 1, -85, 13, 'cuba'],
    ['panama', '巴拿马', 2, -80, 8.5, 'colombia', true],
    ['cuba', '古巴', 3, -79, 22, 'us haiti', true],
    ['haiti', '海地', 1, -72.4, 19, 'dominicanrepublic'],
    ['dominicanrepublic', '多米尼加', 1, -70.5, 19],
  ],
  sa: [
    ['colombia', '哥伦比亚', 1, -74, 4, 'venezuela ecuador'],
    ['venezuela', '委内瑞拉', 2, -66, 8, 'brazil', true],
    ['brazil', '巴西', 2, -52, -12, 'uruguay', true],
    ['ecuador', '厄瓜多尔', 2, -78, -1, 'peru'],
    ['peru', '秘鲁', 2, -75, -10, 'bolivia chile'],
    ['bolivia', '玻利维亚', 2, -65, -17, 'paraguay'],
    ['paraguay', '巴拉圭', 2, -58, -23, 'uruguay argentina'],
    ['uruguay', '乌拉圭', 2, -56, -33, 'argentina'],
    ['chile', '智利', 3, -72, -35, 'argentina', true],
    ['argentina', '阿根廷', 2, -64, -37, '', true],
  ],
  eu: [
    ['canada', '加拿大', 4, -100, 58, 'us uk'],
    ['uk', '英国', 5, -3, 54, 'norway benelux france'],
    ['benelux', '比荷卢', 3, 5, 51, 'westgermany'],
    ['france', '法国', 3, 2, 46, 'westgermany italy spain algeria', true],
    ['spain', '西班牙／葡萄牙', 2, -5, 40, 'italy morocco'],
    ['italy', '意大利', 2, 12, 42, 'austria yugoslavia greece', true],
    ['greece', '希腊', 2, 22, 39, 'yugoslavia bulgaria turkey'],
    ['turkey', '土耳其', 2, 35, 39, 'romania bulgaria syria'],
    ['westgermany', '西德', 4, 9, 50, 'denmark eastgermany austria', true],
    ['eastgermany', '东德', 3, 13, 52, 'poland austria czechoslovakia', true],
    ['poland', '波兰', 3, 19, 52, 'ussr czechoslovakia', true],
    ['czechoslovakia', '捷克斯洛伐克', 3, 17, 49, 'hungary'],
    ['hungary', '匈牙利', 3, 19, 47, 'austria yugoslavia romania'],
    ['romania', '罗马尼亚', 3, 25, 46, 'ussr yugoslavia'],
    ['yugoslavia', '南斯拉夫', 3, 18, 44],
    ['bulgaria', '保加利亚', 3, 25, 43],
    ['austria', '奥地利', 4, 14, 47],
    ['finland', '芬兰', 4, 26, 64, 'ussr sweden'],
    ['denmark', '丹麦', 3, 10, 56, 'sweden'],
    ['sweden', '瑞典', 4, 16, 62, 'norway'],
    ['norway', '挪威', 4, 9, 62],
  ],
  me: [
    ['libya', '利比亚', 2, 17, 27, 'tunisia egypt', true],
    ['egypt', '埃及', 2, 30, 27, 'sudan israel', true],
    ['israel', '以色列', 4, 35, 31, 'lebanon syria jordan', true],
    ['lebanon', '黎巴嫩', 1, 35.9, 34, 'syria jordan'],
    ['syria', '叙利亚', 2, 39, 35],
    ['jordan', '约旦', 2, 37, 31, 'iraq saudiarabia'],
    ['iraq', '伊拉克', 3, 44, 33, 'iran gulfstates saudiarabia', true],
    ['iran', '伊朗', 2, 54, 32, 'afghanistan pakistan', true],
    ['gulfstates', '海湾诸国', 3, 55, 23, 'saudiarabia'],
    ['saudiarabia', '沙特阿拉伯', 3, 45, 24, '', true],
  ],
  af: [
    ['morocco', '摩洛哥', 3, -7, 32, 'algeria westafricanstates'],
    ['algeria', '阿尔及利亚', 2, 2, 28, 'tunisia saharanstates', true],
    ['tunisia', '突尼斯', 2, 9, 34],
    ['westafricanstates', '西非诸国', 2, -10, 13, 'ivorycoast'],
    ['saharanstates', '撒哈拉诸国', 1, 9, 17, 'nigeria'],
    ['ivorycoast', '科特迪瓦', 2, -5, 7, 'nigeria'],
    ['nigeria', '尼日利亚', 1, 8, 9, 'cameroon', true],
    ['cameroon', '喀麦隆', 1, 12, 5, 'zaire'],
    ['zaire', '扎伊尔', 1, 23, -3, 'angola zimbabwe', true],
    ['angola', '安哥拉', 1, 17, -12, 'southafrica botswana', true],
    ['southafrica', '南非', 3, 25, -30, 'botswana', true],
    ['botswana', '博茨瓦纳', 2, 24, -22, 'zimbabwe'],
    ['zimbabwe', '津巴布韦', 1, 30, -19, 'seafricanstates'],
    ['seafricanstates', '东南非诸国', 1, 36, -14, 'kenya'],
    ['kenya', '肯尼亚', 2, 38, 0, 'somalia'],
    ['somalia', '索马里', 2, 46, 6, 'ethiopia'],
    ['ethiopia', '埃塞俄比亚', 1, 40, 9, 'sudan'],
    ['sudan', '苏丹', 1, 30, 14],
  ],
  as: [
    ['afghanistan', '阿富汗', 2, 66, 34, 'ussr pakistan'],
    ['pakistan', '巴基斯坦', 2, 69, 30, 'india', true],
    ['india', '印度', 3, 78, 22, 'burma', true],
    ['burma', '缅甸', 2, 96, 21, 'laos'],
    ['laos', '老挝／柬埔寨', 1, 104, 16, 'thailand vietnam'],
    ['thailand', '泰国', 2, 100, 15, 'vietnam malaysia', true],
    ['vietnam', '越南', 1, 108, 14],
    ['malaysia', '马来西亚', 2, 102, 4, 'indonesia australia'],
    ['indonesia', '印度尼西亚', 1, 115, -3, 'philippines'],
    ['philippines', '菲律宾', 2, 122, 13, 'japan'],
    ['australia', '澳大利亚', 4, 134, -25],
    ['taiwan', '台湾', 3, 121, 24, 'japan southkorea'],
    ['japan', '日本', 4, 138, 36, 'southkorea us', true],
    ['northkorea', '朝鲜', 3, 127, 40, 'southkorea ussr', true],
    ['southkorea', '韩国', 3, 128, 36, '', true],
  ],
}

// Mapboard DC1:DF84 uses A78:B86 as the region key. Austria and Finland
// count in both halves, Greece and Turkey in the west. Taiwan is Asia only.
const eastern = new Set(['eastgermany', 'poland', 'czechoslovakia', 'hungary', 'romania', 'yugoslavia', 'bulgaria'])
const southeast = new Set(['burma', 'laos', 'thailand', 'vietnam', 'malaysia', 'indonesia', 'philippines'])
export const countries = Object.create(null)
for (const [region, rows] of Object.entries(board)) {
  for (const [id, name, stability, lon, lat, targets, bg = false] of rows) {
    countries[id] = {
      name, region, stability, bg, links: targets ? targets.split(' ') : [],
      x: (180 + lon) / 3.6, y: (90 - lat) / 1.8,
      east: eastern.has(id) || id === 'austria' || id === 'finland',
      west: region === 'eu' && !eastern.has(id),
      sea: southeast.has(id),
    }
  }
}
export const ids = Object.freeze(Object.keys(countries))
for (const id of ids) {
  for (const other of countries[id].links) {
    if (other === 'us' || other === 'ussr') continue
    const back = countries[other].links
    if (!back.includes(id)) back.push(id)
  }
}
for (const c of Object.values(countries)) {
  Object.freeze(c.links)
  Object.freeze(c)
}
Object.freeze(countries)

// Fixed starting influence only. Discretionary Eastern/Western European
// influence is placed by the players in separate setup steps.
export function initial() {
  const inf = Object.fromEntries(ids.map(id => [id, [0, 0]]))
  const fixed = [
    { eastgermany: 3, finland: 1, iraq: 1, syria: 1, northkorea: 3 },
    { canada: 2, panama: 1, uk: 5, southafrica: 1, israel: 1, iran: 1,
      australia: 4, philippines: 1, southkorea: 1, japan: 1 },
  ]
  fixed.forEach((placements, seat) => {
    for (const [id, n] of Object.entries(placements)) inf[id][seat] = n
  })
  return inf
}

export function control(s, id) {
  if (id === 'ussr') return 0
  if (id === 'us') return 1
  const c = countries[id]
  const pair = s.inf[id]
  if (!c || !pair) return null
  const margin = pair[1] - pair[0]
  return Math.abs(margin) < c.stability ? null : Number(margin > 0)
}

export const regionNames = Object.freeze({
  ca: '中美洲', sa: '南美洲', eu: '欧洲', me: '中东', af: '非洲', as: '亚洲', sea: '东南亚',
})
const awards = {
  ca: [0, 1, 3, 5], sa: [0, 2, 5, 6], eu: [0, 3, 7, null],
  me: [0, 3, 5, 7], af: [0, 1, 4, 6], as: [0, 3, 7, 9],
}
const labels = ['无存在', '存在', '支配', '控制']
const sides = ['苏联', '美国']
const members = Object.fromEntries(Object.keys(board).map(region =>
  [region, ids.filter(id => countries[id].region === region)]))
members.sea = [...southeast]

function evaluate(s, region, formosan, exclude) {
  if (!Object.hasOwn(members, region)) throw new Error('计分地区无效')
  const count = [0, 0]
  const bg = [0, 0]
  const adjacent = [0, 0]
  let totalBg = 0
  for (const id of members[region]) {
    const c = countries[id]
    const battleground = c.bg || (formosan && id === 'taiwan')
    if (battleground) totalBg++
    // Shuttle removes a Soviet BG from every scoring bonus and the Soviet
    // country total. It does not reduce the requirement for regional Control.
    if (id === exclude) continue
    const seat = control(s, id)
    if (seat === null) continue
    count[seat]++
    if (battleground) bg[seat]++
    if (c.links.includes(seat === 0 ? 'us' : 'ussr')) adjacent[seat]++
  }
  const levels = [0, 1].map(p => {
    if (region === 'sea' || !count[p]) return 0
    if (count[p] <= count[1 - p]) return 1
    if (bg[p] === totalBg) return 3
    if (bg[p] > bg[1 - p] && count[p] > bg[p]) return 2
    return 1
  })
  return { count, bg, adjacent, levels }
}

// Summit and other non-scoring events ignore both #35 and #73.
export function status(s, region) {
  return evaluate(s, region, false, null).levels
}

// Pure scoring preview. The caller consumes #73 on the next Asia or Middle
// East scoring card, even when no Soviet battleground is controlled.
export function breakdown(s, region, { final = false, exclude } = {}) {
  const name = regionNames[region]
  const formosan = region === 'as' && s.flags?.[35] && control(s, 'taiwan') === 1
  const comments = []
  if (formosan) comments.push('台湾计作战场')
  let excluded = null
  if (!final && s.flags?.[73] && (region === 'as' || region === 'me')) {
    const eligible = members[region].filter(id => countries[id].bg && control(s, id) === 0)
    if (exclude != null && !eligible.includes(exclude)) throw new Error('穿梭外交须选择本地区苏联控制的战场')
    // Only Japan can change the adjacency bonus. Prefer it for automated play.
    excluded = exclude ?? (eligible.includes('japan') ? 'japan' : eligible[0])
    comments.push(excluded ? `穿梭外交排除${countries[excluded].name}` : '穿梭外交无可排除战场')
  }
  const data = evaluate(s, region, formosan, excluded)
  const { count, levels, bg, adjacent } = data
  if (region === 'sea') {
    // Card #38 gives one per country, plus a second point for Thailand.
    const points = count.map((n, p) => n + bg[p])
    return { ...data, points, vp: points[1] - points[0], winner: null, description: `东南亚计分 · 苏联 ${points[0]} 分，美国 ${points[1]} 分` }
  }
  if (region === 'eu' && levels.includes(3)) {
    const winner = levels.indexOf(3)
    // Immediate victory replaces VP awards for both sides.
    return { ...data, points: [0, 0], vp: 0, winner, description: `欧洲计分 · ${sides[winner]}控制欧洲，立即获胜` }
  }
  const points = levels.map((level, p) => awards[region][level] + bg[p] + adjacent[p])
  const summaries = points.map((n, p) => `${sides[p]}${labels[levels[p]]} ${n} 分`)
  const description = [`${name}计分`, summaries.join('，'), ...comments].join(' · ')
  return { ...data, points, vp: points[1] - points[0], winner: null, description }
}

export function score(s, region, options = {}) {
  const { vp, winner, description } = breakdown(s, region, options)
  return { vp, winner, description }
}
