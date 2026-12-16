import test from 'node:test'
import assert from 'node:assert/strict'
import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {spawnSync} from 'node:child_process'
import {JSDOM} from 'jsdom'

function project(t){
  const cwd=mkdtempSync(join(tmpdir(),'tongzhuo-generator-'))
  t.after(()=>rmSync(cwd,{recursive:true,force:true}))
  const file=path=>join(cwd,path)
  for(const name of ['games','ui','server','drizzle','scripts/new-game.mjs','scripts/game-template','package.json'])
    cpSync(new URL('../'+name,import.meta.url),file(name),{recursive:true})
  mkdirSync(file('tests'))
  const env={...process.env}
  delete env.NODE_TEST_CONTEXT
  const exec=(...args)=>spawnSync(process.execPath,args,{cwd,env,encoding:'utf8'})
  const create=(...args)=>exec('scripts/new-game.mjs',...args)
  const read=path=>readFileSync(file(path),'utf8')
  const write=(path,text)=>writeFileSync(file(path),text)
  const registries=()=>[read('games/index.mjs'),read('ui/extra-catalogue.js')]
  return {exec,file,read,write,create,registries,load:path=>import(pathToFileURL(file(path)))}
}
function success(r){
  assert.equal(r.status,0,r.stderr+r.stdout)
}

test('脚手架 · 两次生成保留既有游戏，生成的测试可独立运行',async t=>{
  const app=project(t)
  success(app.create('sky-port','星港：信号'))
  success(app.create('stars2','星空'))
  const {games}=await app.load('games/index.mjs')
  assert.ok(games.brass&&games.twilight&&games.stars2)
  assert.equal(games['sky-port'].maxPlayers,4)
  assert.match(app.read('docs/games/sky-port.md'),/星港：信号/)
  success(app.exec('--test','tests/sky-port.test.mjs','tests/stars2.test.mjs'))
  const {extraCatalogue}=await app.load('ui/extra-catalogue.js')
  assert.equal(extraCatalogue['sky-port'].title,'星港：信号')
  assert.equal(extraCatalogue.stars2.title,'星空')
  assert.equal(typeof extraCatalogue.stars2.ui.renderTable,'function')
  const {chapters}=await extraCatalogue['sky-port'].learn()
  const {window}=new JSDOM('<main></main>')
  t.after(()=>window.close())
  const root=window.document.querySelector('main')
  const chapter=chapters[0]
  const [intro,tour]=chapter.steps
  assert.ok(intro.kind==='intro'&&intro.win&&intro.goal)
  assert.equal(tour.kind,'tour')
  let state=chapter.start()
  for(const step of chapter.steps){
    const room={...chapter.room(state),tutorial:true}
    extraCatalogue['sky-port'].ui.renderTable(root,room,action=>{state=chapter.play(state,action)})
    const target=root.querySelector(step.target||step.focus)
    if(step.target||step.focus)assert.ok(target)
    if(step.target)assert.ok(step.rule)
    if(step.submit){
      const old=state.serial
      target.click()
      assert.equal(state.serial,old+1)
    }
    if(step.advance)state=step.advance(state)
  }
  assert.equal(chapter.room(state).result.winner,0)
})

test('脚手架 · 非法 ID、标题注入、保留名、同名文件和链接均不改动已有文件',t=>{
  const app=project(t)
  success(app.create('demo','演示'))
  const original=app.registries()
  app.write('games/demo.mjs','// custom rules')
  for(const id of ['../demo','a/b','a\'b','toString','constructor','__proto__','a--b','index','brass','demo','a'.repeat(33)])
    assert.notEqual(app.create(id,'测试').status,0,id)
  for(const title of [' ','<img src=x>','"><script>','\n注入\n标题','${x}','文'.repeat(33)])
    assert.notEqual(app.create('invalid',title).status,0,title)
  assert.equal(app.read('games/demo.mjs'),'// custom rules')
  assert.ok(!existsSync(app.file('games/invalid.mjs')))
  app.write('tests/used.test.mjs','// sentinel')
  assert.notEqual(app.create('used','已有测试').status,0)
  assert.equal(app.read('tests/used.test.mjs'),'// sentinel')
  assert.ok(!existsSync(app.file('games/used.mjs')))
  app.write('ui/learn-exists.js','// previous lesson')
  assert.notEqual(app.create('exists','教学重名').status,0)
  assert.equal(app.read('ui/learn-exists.js'),'// previous lesson')
  assert.ok(!existsSync(app.file('games/exists.mjs')))
  symlinkSync(app.file('games/demo.mjs'),app.file('ui/link.js'))
  assert.notEqual(app.create('link','已有链接').status,0)
  assert.deepEqual(app.registries(),original)
})

test('脚手架 · 遇到既有注册项或未知格式时安全退出',t=>{
  const app=project(t)
  for(const text of ["export const extraCatalogue = {'other':{}}","export const extraCatalogue = build()"]){
    app.write('ui/extra-catalogue.js',text)
    const original=app.registries()
    assert.notEqual(app.create('other','重复').status,0)
    assert.deepEqual(app.registries(),original)
    assert.ok(!existsSync(app.file('games/other.mjs')))
  }
})

test('脚手架 · 真实房间服务运行 1 名真人和 3 个 AI，回执、私有手牌和结算均可重载',async t=>{
  const app=project(t)
  success(app.create('galaxy','星图'))
  const {openDatabase}=await app.load('server/sqlite.mjs')
  const {api}=await app.load('server/api.mjs')
  const db=openDatabase(':memory:')
  t.after(()=>db.db.close())
  let cookie=''
  async function request(path,data){
    const req=new Request('https://test.invalid/api/'+path,{headers:{cookie,'Content-Type':'application/json'},
      ...(data?{method:'POST',body:JSON.stringify(data)}:{})})
    const res=await api(req,db)
    if(res.headers.has('Set-Cookie'))cookie=res.headers.get('Set-Cookie').split(';')[0]
    const body=await res.json()
    assert.equal(res.status,200,body.error)
    return body.room
  }
  await request('register',{name:'观星人',password:'only-for-testing'})
  let room=await request('rooms',{game:'galaxy',capacity:4,ai:true})
  const path='rooms/'+room.id
  for(let i=0;i<4;i++){
    assert.equal(room.view.turn,0)
    assert.equal(room.view.hand.length,4-i)
    assert.ok(room.view.players.every(p=>!('hand' in p)))
    room=await request(path+'/play',{action:{serial:room.view.serial,card:room.view.hand[0]}})
    assert.deepEqual(await request(path),room)
  }
  assert.equal(room.status,'finished')
  assert.equal(room.view.receipts.length,16)
  assert.ok(room.logs.includes(room.result.reason))
})

test('脚手架 · 等待回执读完后开放行动，正确传递回看和提交参数',async t=>{
  const app=project(t)
  success(app.create('signals','信号'))
  const {window}=new JSDOM('<main></main>')
  globalThis.document=window.document
  t.after(()=>{window.close();delete globalThis.document})
  const root=document.querySelector('main')
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  window.HTMLDialogElement.prototype.close=function(){this.open=false}
  const {games:{signals:game}}=await app.load('games/index.mjs')
  const {extraCatalogue:{signals:{ui}}}=await app.load('ui/extra-catalogue.js')
  const initial=game.create()
  const state=game.play(initial,0,game.bot(initial,0))
  const view=game.view(state,1)
  const room={id:'DEMO01',game:'signals',createdAt:100,seat:1,status:'playing',players:['<img src=x>','观星人'],view,result:null,logs:game.logs(state)}
  let sent
  ui.renderTable(root,room,action=>{sent=action})
  assert.ok(!root.querySelector('img'))
  const first=root.querySelector('.hand button')
  assert.ok(first.disabled)
  assert.ok(document.querySelector('#action-feed[open]'))
  document.querySelector('[data-feed-accept]').click()
  assert.ok(!first.disabled)
  first.click()
  assert.deepEqual(sent,{serial:1,card:view.hand[0]})
  assert.ok(first.disabled)
  root.querySelector('.replay').click()
  const history=document.querySelector('#action-feed[open]')
  assert.match(history.textContent,/第 1 轮/)
  assert.match(history.textContent,/打出 [1-6] 点/)
  assert.ok(!history.querySelector('img'))
})
