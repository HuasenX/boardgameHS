import { build } from 'esbuild'
import {cpSync,mkdirSync,writeFileSync,existsSync} from 'node:fs'
import {assets} from '../server/static.mjs'
mkdirSync('dist/server',{recursive:true})
mkdirSync('dist/.openai',{recursive:true})
if(existsSync('.openai/hosting.json')) cpSync('.openai/hosting.json','dist/.openai/hosting.json')
cpSync('drizzle','dist/drizzle',{recursive:true})
const bundle=await build({entryPoints:['server/worker.mjs'],bundle:true,format:'esm',platform:'browser',write:false,target:'es2022'})
const content=bundle.outputFiles[0].text+'\nconst files='+JSON.stringify(assets())+';\nexport default {fetch(req,env){return handle(req,env.DB,files)}};\n'
writeFileSync('dist/server/index.js',content)
console.log('Worker ready',content.length)
