// An isolated, disposable application tree. The multiplayer test table and
// its accounts never enter the deployed registry or the normal local DB.
import {cpSync,mkdtempSync,readFileSync,writeFileSync,renameSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'

export function sandbox({web=false}={}){
  const root=mkdtempSync(join(tmpdir(),'tongzhuo-group-'))
  const file=path=>join(root,path)
  const copy=(from,to=from)=>cpSync(new URL('../../'+from,import.meta.url),file(to),{recursive:true})
  for(const dir of ['server','games','ui','drizzle','package.json'])copy(dir)
  copy('tests/foundry/game.mjs','games/foundry.mjs')
  renameSync(file('games/index.mjs'),file('games/base.mjs'))
  writeFileSync(file('games/index.mjs'),`import {games as base} from './base.mjs'
    import * as foundry from './foundry.mjs'
    export const games=Object.freeze({...base,foundry})`)
  if(web){
    copy('art')
    copy('tests/foundry/table.js','ui/foundry.js')
    copy('tests/foundry/style.css','ui/foundry.css')
    writeFileSync(file('ui/extra-catalogue.js'),`import * as ui from './foundry.js'
      export const extraCatalogue={foundry:{title:'潮汐工坊',type:'策略',time:'5–10',level:'简单',
        line:'在潮汐之间采集木料和陶土，完成港口订单。多人组桌本地测试。',cover:'space',poster:'space',ui}}`)
    const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8')
    writeFileSync(file('index.html'),html.replace('</head>','<link rel="stylesheet" href="/ui/foundry.css"></head>'))
  }
  return {file,load:path=>import(pathToFileURL(file(path))),dispose:()=>rmSync(root,{recursive:true,force:true})}
}
