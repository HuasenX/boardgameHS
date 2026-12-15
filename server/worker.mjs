import {api} from './api.mjs'

export async function handle(request,db,files){
  const path=new URL(request.url).pathname
  if(path.startsWith('/api/')) return api(request,db)
  const file=files[path==='/'?'/index.html':path]
  if(!file) return new Response('页面不存在',{status:404})
  const [mime,raw]=file
  const headers={
    'Content-Type':mime+(mime.startsWith('text/')?'; charset=utf-8':''),
    'Cache-Control': path.endsWith('.webp')||path.endsWith('.woff')?'public, max-age=86400':'no-cache',
    'Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'
  }
  const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0))
  return new Response(bytes,{headers})
}
