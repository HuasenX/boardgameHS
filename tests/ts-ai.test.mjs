import {test} from 'node:test'
import assert from 'node:assert/strict'
import {choose} from '../games/ts-ai.mjs'
import {countries,ids,initial,control} from '../games/ts-map.mjs'

function view(options, extras={}){
  return {
    options:options.map(value=>({value,label:String(value)})),
    inf:initial(), hand:[2,26,100], mil:[0,0], space:[0,0], flags:{}, vp:0,
    turn:2, ar:2, phase:'action',active:0, prompt:'',defcon:2, ...extras,
  }
}
function decision(v,p=0){
  const old=JSON.stringify(v)
  const i=choose(v,p)
  assert.ok(Number.isInteger(i) && i>=0 && i<v.options.length)
  assert.equal(JSON.stringify(v),old)
  return v.options[i].value
}

test('AI 部署控制欧洲战场国，按合法选项索引选择',()=>{
  const inf=initial()
  for (const p of [0,1]){
    const choices=ids.filter(k=>p ? countries[k].west : countries[k].east)
    const v=view(choices,{phase:'setup',inf})
    for(let i=0; i<(p?7:6); i++) inf[decision(v,p)][p]++
  }
  for(const k of ['eastgermany','poland']) assert.equal(control({inf},k),0)
  for(const k of ['westgermany','italy']) assert.equal(control({inf},k),1)
})
test('AI 不在 DEFCON 2 自杀，尊重核潜艇与古巴导弹危机',()=>{
  const v=view(['back','cuba','stop'],{mode:'coup',active:1})
  assert.equal(decision(v,1),'stop')
  v.flags[41]=true
  assert.equal(decision(v,1),'cuba')
  v.flags[40]=1
  assert.equal(decision(v,1),'stop')
  assert.equal(decision(view(['after:4','ops:3','before:4','space:4'])),'space:4')
  assert.equal(decision(view(['event:50','ops:50'])),'ops:50')
  assert.equal(decision(view([1,2,3,4,5],{prompt:'选择 DEFCON 等级'})),2)
})
test('AI 应对免费行动、头条、最后一轮计分与战争游戏',()=>{
  assert.equal(decision(view(['enter','boycott'],{active:1})),'boycott')
  assert.equal(decision(view([8,103],{phase:'headline',selectingHeadline:true}),1),103)
  assert.equal(decision(view(['score:2','ops:6','ops:31'],{ar:6})),'score:2')
  assert.equal(decision(view(['event:100','ops:100'],{vp:-7})),'event:100')
  assert.equal(decision(view(['end','continue'],{vp:-7})),'end')
  assert.equal(decision(view(['end','continue'],{vp:-5})),'continue')
})

test('AI 识别峰会、奥运会、五年计划和对方事件的间接核战风险',()=>{
  assert.equal(decision(view(['event:45','ops:45'])),'ops:45')
  assert.equal(decision(view(['event:20','ops:20'])),'ops:20')
  assert.equal(decision(view(['after:5','before:5','ops:12'],{hand:[4,5,12]})),'ops:12')
  assert.equal(decision(view(['after:50','before:50'],{defcon:3}),1),'before:50')
  const v=view(['before:26','ops:6'],{hand:[26,6]})
  assert.equal(decision(v),'before:26')
  v.inf.cuba[0]=3
  assert.equal(decision(v),'ops:6')
  v.options.push({value:'event:32'})
  assert.equal(decision(v),'event:32')
})

test('AI 选择只依赖公开局面和己方信息，相同输入产生相同合法走法',()=>{
  const v=view(['algeria','mexico','iran','stop','back'],{mode:'influence',hand:[3]})
  const move=decision(v)
  assert.equal(move,'iran')
  const masked=new Proxy(v,{get(obj,key){
    if (['hands','deck','queue'].includes(key)) throw Error('访问隐藏信息')
    return obj[key]
  }})
  assert.equal(decision(masked),move)
})

test('太空优势保留强牌，穿梭外交优先排除日本的邻接分',()=>{
  const v=view(['stop'],{phase:'end',active:null})
  v.options.push({card:8,value:8})
  assert.equal(decision(v),'stop')
  v.options.push({card:26,value:26})
  assert.equal(decision(v),26)
  assert.equal(decision(view(['thailand','japan'],{prompt:'穿梭外交'}),1),'japan')
})

test('太空竞赛允许后选头条时，AI 避免与已展示的头条叠加降低 DEFCON',()=>{
  const v=view([4,18],{phase:'headline',selectingHeadline:true,headlines:[50,null],defcon:3,active:null})
  assert.equal(decision(v,1),18)
  v.headlines=[null,null]
  assert.equal(decision(v,1),4)
})
