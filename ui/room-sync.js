// Shared by the server and the browser. All values here are derived from
// the requesting seat's visible room, never from the private game state.
export function stamp(room) {
  return [room.id,room.createdAt,room.seat,room.version,room.status].join('.')
}
async function fingerprint(logs,last) {
  const bytes=new TextEncoder().encode(JSON.stringify([logs,last]))
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  return Array.from(hash.slice(0,16),b=>b.toString(16).padStart(2,'0')).join('')
}
export async function cursor(room) {
  if(!room)return ''
  const key=stamp(room)
  if(!['twilight','brass'].includes(room.game)||!room.view||!globalThis.crypto?.subtle)return key
  const last=room.view.receipts?.at(-1)
  return [key,room.logs.length,last?.number||0,await fingerprint(room.logs,last)].join(':')
}

// Logs can shrink on undo, and the last 32 receipts form a sliding window.
// Only reuse the old prefix when the server independently verifies it.
export async function packet(room,known) {
  if(!known||!['twilight','brass'].includes(room.game)||!room.view)return {room}
  const [key,n,r,hash]=known.split(':')
  const length=Number(n),last=Number(r)
  if(!key.startsWith([room.id,room.createdAt,room.seat,''].join('.'))||
    !Number.isSafeInteger(length)||length<0||length>room.logs.length||
    !Number.isSafeInteger(last)||last<0||!hash)return {room}
  const receipts=room.view.receipts||[]
  const anchor=receipts.find(entry=>entry.number===last)
  if(last&&!anchor)return {room}
  if(await fingerprint(room.logs.slice(0,length),anchor)!==hash)return {room}
  const view=room.game==='brass'?room.view:{...room.view,receipts:receipts.filter(entry=>entry.number>last)}
  return {room:{...room,view,logs:room.logs.slice(length)},prefix:{key,length,last,first:receipts[0]?.number||0}}
}
export function unpack({room,prefix},base) {
  if(!prefix)return room
  if(!base||stamp(base)!==prefix.key||base.logs.length!==prefix.length||
    room.id!==base.id||room.createdAt!==base.createdAt||room.seat!==base.seat||
    (base.view?.receipts?.at(-1)?.number||0)!==prefix.last)throw Error('需要重新同步对局')
  if(room.game==='brass')return {...room,logs:base.logs.concat(room.logs)}
  const keep=(base.view?.receipts||[]).filter(entry=>entry.number>=prefix.first)
  return {...room,logs:base.logs.concat(room.logs),view:{...room.view,receipts:keep.concat(room.view.receipts)}}
}

export function waitingForOpponent(room) {
  if(room.ai)return false
  if(room.status==='waiting')return true
  if(room.status!=='playing')return false
  const v=room.view
  if(room.game==='twilight')return v.selectingHeadline||!v.options.some(o=>!String(o.value).startsWith('cancel:'))
  if(room.game==='poles')return true
  return v.turn!==room.seat
}
