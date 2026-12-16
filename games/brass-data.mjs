// Retail board and mat. Slot order within a city follows the printed rows,
// left to right. A slot index and a link index are also save-game identifiers.
export const names={
  cotton:'棉纺厂',coal:'煤矿',iron:'铁厂',beer:'酿酒厂',goods:'制造厂',pottery:'陶瓷厂'
}
export const types=Object.keys(names)
const [C,M,I,B,G,P]=types
const town=(name,...slots)=>({name,slots})
const hub=(name,bonus)=>({name,slots:[],merchant:true,bonus})
export const cities={
  stoke:town('斯托克',[C,G],[P,I],[G]),
  leek:town('利克',[C,G],[C,M]),
  belper:town('贝尔珀',[C,G],[M],[P]),
  stone:town('斯通',[C,B],[G,M]),
  uttoxeter:town('尤托克西特',[G,B],[C,B]),
  derby:town('德比',[C,B],[C,G],[I]),
  stafford:town('斯塔福德',[G,B],[P]),
  burton:town('伯顿',[G,M],[B]),
  cannock:town('坎诺克',[G,M],[M]),
  tamworth:town('塔姆沃思',[C,M],[C,M]),
  coalbrookdale:town('科尔布鲁克代尔',[I,B],[I],[M]),
  wolverhampton:town('伍尔弗汉普顿',[G],[G,M]),
  walsall:town('沃尔索尔',[I,G],[G,B]),
  nuneaton:town('纽尼顿',[G,B],[C,M]),
  dudley:town('达德利',[M],[I]),
  birmingham:town('伯明翰',[C,G],[G],[I],[G]),
  coventry:town('考文垂',[P],[G,M],[I,G]),
  kidderminster:town('基德明斯特',[C,M],[C]),
  redditch:town('雷迪奇',[G,M],[I]),
  worcester:town('伍斯特',[C],[C]),
  north:{...town('北农场',[B]),farm:true},
  south:{...town('南农场',[B]),farm:true},
  warrington:hub('沃灵顿','cash'),
  nottingham:hub('诺丁汉','vp3'),
  shrewsbury:hub('什鲁斯伯里','vp4'),
  oxford:hub('牛津','income'),
  gloucester:hub('格洛斯特','develop')
}

const both=(a,b)=>({a,b,canal:true,rail:true})
const rail=(a,b)=>({a,b,canal:false,rail:true})
export const edges=[
  both('belper','derby'), rail('belper','leek'),
  both('derby','nottingham'), rail('derby','uttoxeter'), both('derby','burton'),
  both('leek','stoke'), both('stoke','stone'), both('stoke','warrington'),
  both('stone','stafford'), rail('stone','uttoxeter'), both('stone','burton'),
  both('stafford','cannock'), rail('burton','cannock'), both('burton','tamworth'),
  {a:'burton',b:'walsall',canal:true,rail:false},
  both('cannock','walsall'), both('cannock','north'), both('cannock','wolverhampton'),
  rail('tamworth','walsall'), both('tamworth','nuneaton'), both('walsall','wolverhampton'),
  both('wolverhampton','coalbrookdale'), both('wolverhampton','dudley'),
  both('coalbrookdale','kidderminster'), both('coalbrookdale','shrewsbury'),
  both('dudley','kidderminster'),
  // One tile connects all three spaces, including the farm (rulebook p. 9).
  {...both('kidderminster','worcester'),c:'south'},
  both('worcester','gloucester'),
  both('birmingham','coventry'), both('birmingham','dudley'), rail('birmingham','nuneaton'),
  both('birmingham','oxford'), rail('birmingham','redditch'), both('birmingham','tamworth'),
  both('birmingham','walsall'), both('birmingham','worcester'), rail('coventry','nuneaton'),
  both('redditch','gloucester'), both('redditch','oxford')
]

// Rows, bottom of a player's supply first. The output column for breweries
// denotes Canal output; the build action doubles it during Rail.
// Copies, £, coal, iron, sale beer, output, link icons, income spaces, VP.
const rows={
  cotton:[
    [3,12,0,0,1,0,1,5,5],
    [2,14,1,0,1,0,2,4,5],
    [3,16,1,1,1,0,1,3,9],
    [3,18,1,1,1,0,1,2,12]
  ],
  coal:[
    [1,5,0,0,0,2,2,4,1],
    [2,7,0,0,0,3,1,7,2],
    [2,8,0,1,0,4,1,6,3],
    [2,10,0,1,0,5,1,5,4]
  ],
  iron:[
    [1,5,1,0,0,4,1,3,3],
    [1,7,1,0,0,4,1,3,5],
    [1,9,1,0,0,5,1,2,7],
    [1,12,1,0,0,6,1,1,9]
  ],
  beer:[
    [2,5,0,1,0,1,2,4,4],
    [2,7,0,1,0,1,2,5,5],
    [2,9,0,1,0,1,2,5,7],
    [1,9,0,1,0,1,2,5,10]
  ],
  goods:[
    [1,8,1,0,1,0,2,5,3],
    [2,10,0,1,1,0,1,1,5],
    [1,12,2,0,0,0,0,4,4],
    [1,8,0,1,1,0,1,6,3], // Retail IV differs from rulebook illustration.
    [2,16,1,0,2,0,2,2,8],
    [1,20,0,0,1,0,1,6,7],
    [1,16,1,1,0,0,0,4,9],
    [2,20,0,2,1,0,1,1,11]
  ],
  pottery:[
    [1,17,0,1,1,0,1,5,10],
    [1,0,1,0,1,0,1,1,1],
    [1,22,2,0,2,0,1,5,11],
    [1,0,1,0,1,0,1,1,1],
    [1,24,2,0,2,0,1,5,20]
  ]
}
export const tiles=Object.fromEntries(types.map(type=>[type,rows[type].flatMap((row,i)=>{
  const [copies,cost,coal,iron,beer,output,links,income,vp]=row
  const level=i+1
  const canal=!(type===P&&level===5 || type===B&&level===4)
  const rail=level!==1||type===P
  const develop=!(type===P&&(level===1||level===3))
  return Array.from({length:copies},()=>({level,cost,coal,iron,beer,output,links,income,vp,canal,rail,develop}))
})]))

// The printed outer track uses 1, 2, 3 then 4 spaces per income level.
const track=[]
for(let level=-10;level<=30;level++){
  const width=level<=0?1:level<=10?2:level<=20?3:level===30?3:4
  for(let j=0;j<width;j++)track.push(level)
}
export const maxIncome=track.length-1
export const income=pos=>track[Math.min(maxIncome,Math.max(0,pos))]

// Counts added at each player threshold. Wild cards have a separate supply.
const packs=[
  {stafford:2,burton:2,cannock:2,tamworth:1,walsall:1,coalbrookdale:3,dudley:2,
    kidderminster:2,wolverhampton:2,worcester:2,birmingham:3,coventry:3,nuneaton:1,
    redditch:1,iron:4,coal:2,pottery:2,beer:5},
  {leek:2,stoke:3,stone:2,uttoxeter:1,'cotton+goods':6},
  {belper:2,derby:3,uttoxeter:1,'cotton+goods':2,coal:1,pottery:1}
]
export function deck(n){
  return packs.slice(0,n-1).flatMap(pack=>Object.entries(pack).flatMap(([id,num])=>Array(num).fill(id)))
}

// Active merchant spaces depend on player count. All five printed locations
// remain available to the coal market, even with no eligible merchant tiles.
export function merchants(n){
  const cities=['shrewsbury','gloucester','gloucester','oxford','oxford','warrington','warrington','nottingham','nottingham']
  const demand=[[],[],[C],[G],[C,G,P],[P],[],[C],[G]].slice(0,2*n+1)
  for(let i=demand.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    const swap=demand[i]
    demand[i]=demand[j]
    demand[j]=swap
  }
  return demand.map((types,i)=>({city:cities[i],types,beer:types.length?1:0}))
}
