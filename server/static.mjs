import { readdirSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'
const types={'.js':'text/javascript','.mjs':'text/javascript','.woff':'font/woff','.webp':'image/webp','.svg':'image/svg+xml','.html':'text/html','.css':'text/css','.txt':'text/plain'}
const root=new URL('../',import.meta.url)
export function assets(){
  const files=['index.html',...['ui','art','games'].flatMap(dir=>readdirSync(new URL(dir,root)).map(name=>dir+'/'+name))]
  return Object.fromEntries(files.filter(path=>types[extname(path)]).map(path=>{
    const data=readFileSync(new URL(path,root))
    const type=types[extname(path)]
    return ['/'+path,[type,data.toString('base64')]]
  }))
}
