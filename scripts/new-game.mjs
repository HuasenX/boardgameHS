// Run from this checkout. Only template files under scripts/ are read as code.
import {lstatSync, mkdirSync, readFileSync, renameSync, rmdirSync, unlinkSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const file=path=>join(root,path)
const stat=path=>lstatSync(file(path),{throwIfNoEntry:false})
const read=path=>readFileSync(file(path),'utf8')

function generate(id,title,...extra){
  if(!id||!title||extra.length)throw Error('用法：node scripts/new-game.mjs <id> <中文标题>')
  if(!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id)||id.length>32||
      ['constructor','prototype','index','extra-catalogue','foundry'].includes(id))
    throw Error('游戏 ID 请以小写字母开始，使用小写字母、数字和单个连字符，最多 32 字符，避开保留名')
  // The lobby displays titles in both HTML text and attribute contexts.
  title=title.trim()
  if(!/^[\p{L}\p{N} ·：:，、。！？（）《》—-]{1,32}$/u.test(title)||!/[\p{L}\p{N}]/u.test(title))
    throw Error('标题请使用 1–32 个字、数字、空格或常用中文标点')
  for(const dir of ['games','ui','tests','docs','docs/games']){
    const found=stat(dir)
    if(found&&!found.isDirectory())throw Error(dir+' 必须是本地文件夹')
  }
  const binding='table_'+id.replaceAll('-','_')
  const moduleFile='games/'+id+'.mjs'
  const tableFile='ui/'+id+'.js'
  const lessonFile='ui/learn-'+id+'.js'
  const testFile='tests/'+id+'.test.mjs'
  const sourceFile='docs/games/'+id+'.md'
  const targets=[moduleFile,tableFile,lessonFile,testFile,sourceFile]
  for(const path of targets)if(stat(path))throw Error('拒绝覆盖 '+path)

  // Keep the exports and existing entries intact. A changed registry layout
  // must be reviewed instead of silently adding files that cannot be loaded.
  const rulesPath='games/index.mjs',uiPath='ui/extra-catalogue.js'
  function register(path,anchor,extension,value){
    if(!stat(path)?.isFile())throw Error('注册表缺失或不是常规文件：'+path)
    const old=read(path)
    if(!anchor.test(old))throw Error('无法识别注册表格式：'+path)
    const key=new RegExp('(?:^|[,{\\s])(?:["\']'+id+'["\']|'+id+')\\s*(?=[:,}])','m')
    if(key.test(old)||new RegExp('\\b'+binding+'\\b').test(old))throw Error('游戏 ID 已注册：'+id)
    const next="import * as "+binding+" from './"+id+extension+"'\n"+
      old.replace(anchor,prefix=>prefix+"\n  '"+id+"':"+value+",")
    return {path,old,next}
  }
  const meta="{title:"+JSON.stringify(title)+",type:'策略',time:'3–5',level:'简单',"+
    "line:'每轮打出一张信号牌，争夺逐轮升值的星标。',cover:'space',poster:'poles',ui:"+binding+
    ",learn:()=>import('./learn-"+id+".js')}"
  const updates=[
    register(rulesPath,/^export const games\s*=\s*Object\.freeze\(\{/m,'.mjs',binding),
    register(uiPath,/^export const extraCatalogue\s*=\s*\{/m,'.js',meta)
  ]
  const sources=['rules.mjs','table.js','lesson.js','rules.test.mjs','sources.md'].map(name=>
    read('scripts/game-template/'+name+'.tpl').replaceAll('__ID__',id).replaceAll('__TITLE__',title))
  mkdirSync(file('docs/games'),{recursive:true})
  const created=[],written=[]
  try{
    for(const [i,path] of targets.entries()){
      writeFileSync(file(path),sources[i],{flag:'wx'})
      created.push(path)
    }
    for(const update of updates){
      const staged=update.path+'.new-'+process.pid
      writeFileSync(file(staged),update.next,{flag:'wx'})
      try{
        if(read(update.path)!==update.old)throw Error('注册表已变化，请重试')
        renameSync(file(staged),file(update.path))
        written.push(update)
      }finally{if(stat(staged))unlinkSync(file(staged))}
    }
  }catch(error){
    for(const {path,old,next} of written)if(read(path)===next)writeFileSync(file(path),old)
    for(const path of created)unlinkSync(file(path))
    throw error
  }
  console.log('已在本地注册《'+title+'》\n'+targets.join('\n')+
    '\n运行 node --test '+testFile+'，然后启动或重启 npm run dev')
}

try{
  // Serialize generators so two concurrent runs cannot drop each other's keys.
  const lock=file('.new-game.lock')
  mkdirSync(lock)
  try{generate(...process.argv.slice(2))}finally{rmdirSync(lock)}
}catch(error){
  console.error(error.message)
  process.exitCode=1
}
