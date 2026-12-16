import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'
const types={'.js':'text/javascript','.mjs':'text/javascript','.woff':'font/woff','.webp':'image/webp','.svg':'image/svg+xml','.html':'text/html','.css':'text/css','.txt':'text/plain'}
const root=new URL('../',import.meta.url)
export function assets(){
  const photos=new URL('art/ts/',root)
  const brass=new URL('art/brass/',root)
  const refs=existsSync(brass)?readdirSync(brass).filter(x=>/^[a-z0-9-]+\.webp$/.test(x)).map(x=>'art/brass/'+x):[]
  const files=['index.html',...refs,...(existsSync(photos)?readdirSync(photos).filter(x=>/^\d+\.webp$/.test(x)).map(x=>'art/ts/'+x):[]),...['ui','art','games'].flatMap(dir=>readdirSync(new URL(dir,root)).map(name=>dir+'/'+name))]
  const dataByPath=Object.fromEntries(files.filter(path=>types[extname(path)]).map(path=>{
    const data=readFileSync(new URL(path,root))
    const type=types[extname(path)]
    return ['/'+path,[type,data.toString('base64')]]
  }))
  if(refs.length){
    const manifest=refs.map(path=>path.slice(10,-5))
    const src='export const illustrations = '+JSON.stringify(manifest)
    dataByPath['/ui/brass-art.js']=[types['.js'],Buffer.from(src).toString('base64')]
  }
  return dataByPath
}
