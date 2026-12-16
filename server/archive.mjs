// Only room_events.state uses this codec. The live room always contains raw JSON.
// ~1{d,c}{version}:<base digest if delta><target digest><payload>
// Uppercase modes mean gzip + base64. '~' cannot begin legacy JSON.
// Delta instructions start with a variable length integer. Low bit 0 means
// a literal, 1 means a copy followed by its offset. Other bits give length.
// Offsets refer to the entire previous string
// in JS code units, so a range is reusable (e.g. for the hidden draft copy).
const utf8 = new TextEncoder()
const decoder = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
const DIGEST = 16
const KEY = 12
const STRIDE = 8

function base64(bytes) {
  let text = ''
  for (let i=0;i<bytes.length;i+=8192)
    text += String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(text)
}

async function digest(text) {
  const bytes = await crypto.subtle.digest('SHA-256',utf8.encode(text))
  return base64(new Uint8Array(bytes,0,12))
}

async function transform(bytes,stream) {
  const output = new Response(bytes).body.pipeThrough(stream)
  return new Uint8Array(await new Response(output).arrayBuffer())
}

// A sparse index bounds memory for long games. Keep early and recent matches
// for repeated strings such as logs, menu entries and card history.
function indexOfRanges(base) {
  const index = new Map()
  for (let i=0;i<=base.length-KEY;i+=STRIDE) {
    const key = base.slice(i,i+KEY)
    const prior = index.get(key)
    if (prior===undefined) index.set(key,i)
    else if (typeof prior==='number') index.set(key,[prior,i])
    else if (prior.length < 3) prior.push(i)
    else prior[2] = i
  }
  return index
}

// Printable 5-bit groups avoid JSON escaping and preserve SQLite TEXT.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
function number(n) {
  let out = ''
  while (n>=32) { out+=alphabet[32+n%32]; n=Math.floor(n/32) }
  return out+alphabet[n]
}
const lowSurrogate = n => n>=0xdc00 && n<=0xdfff

function delta(base,next) {
  const ops = []
  function literal(from,to) {
    if (to>from) ops.push(number(2*(to-from)),next.slice(from,to))
  }
  let index, start = 0
  for (let i=0;i<=next.length-KEY;) {
    // Avoid building the index at all for identical snapshots.
    const match = i===0 && base.startsWith(next.slice(0,KEY))
      ? 0 : (index ??= indexOfRanges(base)).get(next.slice(i,i+KEY))
    if (match===undefined) { i++; continue }
    const candidates = typeof match==='number' ? [match] : match
    let pos, left, right, best=0
    for (const src of candidates) {
      let from=i, end=i+KEY
      const shift = src-i
      while (from>start && from+shift>0 && base.charCodeAt(from-1+shift)===next.charCodeAt(from-1)) from--
      while (end<next.length && base.charCodeAt(end+shift)===next.charCodeAt(end)) end++
      if (end-from > best) {
        best = end-from
        pos = from+shift
        left = from
        right = end
      }
      if (right===next.length) break
    }
    // Keep surrogate pairs intact across literal/copy boundaries.
    if (lowSurrogate(next.charCodeAt(left))) { left++; pos++ }
    if (lowSurrogate(next.charCodeAt(right))) right--
    literal(start,left)
    ops.push(number((right-left)*2+1),number(pos))
    start = i = right
  }
  literal(start,next.length)
  return ops.join('')
}

function restore(base,payload) {
  const parts = []
  let i = 0
  function read() {
    let value=0, scale=1
    for (;;) {
      const digit=alphabet.indexOf(payload[i++])
      if (digit<0 || scale>2**30) throw Error('Invalid archive integer')
      value+=scale*(digit%32)
      if (digit<32) return value
      scale*=32
    }
  }
  while (i<payload.length) {
    const token=read(), len=Math.floor(token/2)
    if (!len) throw Error('Invalid archive length')
    if (token%2) {
      const pos=read()
      if (pos+len>base.length) throw Error('Invalid archive copy range')
      parts.push(base.slice(pos,pos+len))
    } else {
      if (i+len>payload.length) throw Error('Invalid archive literal')
      parts.push(payload.slice(i,i+len))
      i+=len
    }
  }
  return parts.join('')
}

export function isCheckpoint(encoded) {
  return encoded == null || !encoded.startsWith('~') || /^~1[cC]/.test(encoded)
}

export async function encodeArchive(previous,next,version,checkpoint=false) {
  if (next==null) return null
  if (!Number.isSafeInteger(version) || version<0) throw Error('Invalid archive version')
  const full = checkpoint || previous==null
  let mode = full ? 'c' : 'd'
  const [source,target] = await Promise.all([full ? '' : digest(previous),digest(next)])
  let payload = full ? next : delta(previous,next)
  if (payload.length >= 256 && typeof CompressionStream==='function') {
    const bytes = utf8.encode(payload)
    // A stream costs more than the savings on very small actions.
    if (bytes.length>535 || full) {
      const packed = await transform(bytes,new CompressionStream('gzip'))
      if (4*Math.ceil(packed.length/3)<bytes.length) {
        mode = mode.toUpperCase()
        payload = base64(packed)
      }
    }
  }
  return '~1'+mode+version+':'+source+target+payload
}

export async function decodeArchive(previous,encoded,version) {
  if (encoded==null || !encoded.startsWith('~')) return encoded
  const header = /^~1([cCdD])([0-9]+):/.exec(encoded)
  if (!header || Number(header[2])!==version) throw Error('Invalid archive version')
  const mode = header[1]
  let offset = header[0].length
  const full = mode.toLowerCase()==='c'
  if (!full) {
    if (previous==null || await digest(previous)!==encoded.slice(offset,offset+DIGEST))
      throw Error('Archive base mismatch')
    offset+=DIGEST
  }
  const target = encoded.slice(offset,offset+DIGEST)
  let payload = encoded.slice(offset+DIGEST)
  if (mode===mode.toUpperCase()) {
    const bytes = Uint8Array.from(atob(payload),ch=>ch.charCodeAt(0))
    payload = decoder.decode(await transform(bytes,new DecompressionStream('gzip')))
  }
  const next = full ? payload : restore(previous,payload)
  if (await digest(next)!==target) throw Error('Archive checksum mismatch')
  return next
}
